/////////////////////////////////////////////////////////
// This file is like the front desk of the UI 
// it offers and handles all these different services for the user 
// * - /api/upload: Upload a document (like ordering food)
// * - /api/query: Ask a question (like asking the waiter a question)
// * - /api/metrics: Get usage stats (like checking your bill)
// * - /api/documents: List uploaded files (like seeing your order history)
// * 
// * FLOW:
// * Frontend → API Route → Processing/Storage → Response → Frontend
/////////////////////////////////////////////////////////

import type { Express } from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import { storage } from "./utils/storage";
import { processPDF, processTranscript } from "./utils/pdf-processor";
import { processAudio, isAudioFile } from "./audio-processor";
import { generateTextEmbedding, generateImageEmbedding } from "./utils/embeddings";
import { executeRAG } from "./utils/rag-pipeline";
import { apiQueue, trackAPIUsage, trackWhisperUsage, trackImageEmbeddingUsage, checkCostLimits } from "./utils/rate-limiter";
import type { UploadResponse, QueryResponse } from "@/shared/schema";


// Tells server to store uploaded files in memory
const upload = multer({ storage: multer.memoryStorage() });

export async function registerRoutes(app: Express): Promise<Server> {
  

//upload and process document 
// * WHAT IT DOES:
// * 1. Receives a PDF, TXT, or AUDIO file from the user
// * 2. Saves it to our database (with status "processing")
// * 3. Starts background processing (extract/transcribe text, chunk create embeddings, 
//       store chunks and embeddings in data base, mark document as ready.)
// * 4. Returns immediately (doesn't wait for processing to finish)

app.post("/api/upload", upload.single("file"), async (req, res) => {
    try {
      // Check if file exists
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "No file uploaded",
        } as UploadResponse);
      }

      const filename = req.file.originalname;
      const isPDF = filename.toLowerCase().endsWith(".pdf");
      const isText = filename.toLowerCase().endsWith(".txt");
      const isAudio = isAudioFile(filename);

      // Only accept PDF, TXT, or AUDIO files
      if (!isPDF && !isText && !isAudio) {
        return res.status(400).json({
          success: false,
          message: "Only PDF, TXT, and audio files (.mp3, .wav, .m4a, .webm) are supported",
        } as UploadResponse);
      }

      // Determine document type
      let docType: "pdf" | "transcript" | "audio";
      if (isPDF) docType = "pdf";
      else if (isAudio) docType = "audio";
      else docType = "transcript";

      // Create document record in database
      const doc = await storage.createDocument({
        filename,
        type: docType,
        textChunks: [],
        imageCount: 0,
      });

      // Process file asynchronously (in the background)
      apiQueue.add(async () => {
        try {
          // Make sure we're not over budget before processing
          checkCostLimits();

          // Process based on file type
          let processed;
          let audioDuration: number | undefined;
          let transcriptionCost: number | undefined;

          if (isAudio) {
            // Process audio file - transcribe with Whisper
            const audioResult = await processAudio(req.file!.buffer, filename);
            processed = {
              text: audioResult.transcript,
              textChunks: audioResult.textChunks,
              pageCount: 0,
              images: [],
            };
            audioDuration = audioResult.duration;
            transcriptionCost = audioResult.transcriptionCost;
            
            // Track Whisper usage separately
            if (audioDuration !== undefined && transcriptionCost !== undefined) {
              trackWhisperUsage(audioDuration, transcriptionCost);
              console.log(`Audio transcribed: ${filename} (${audioDuration.toFixed(2)}s, $${transcriptionCost.toFixed(4)})`);
            }
          } else if (isPDF) {
            processed = await processPDF(req.file!.buffer);
          } else {
            const text = req.file!.buffer.toString("utf-8");
            processed = await processTranscript(text);
          }

          // Update document with audio metadata if applicable
          if (audioDuration !== undefined && transcriptionCost !== undefined) {
            await storage.updateDocumentMetadata(doc.id, {
              audioDuration,
              transcriptionCost,
            });
          }

          // Generate embeddings for text chunks
          let totalTokens = 0;
          for (let i = 0; i < processed.textChunks.length; i++) {
            const chunk = processed.textChunks[i];
            const { embedding, tokensUsed } = await generateTextEmbedding(chunk);
            totalTokens += tokensUsed;

            // Save chunk + embedding to database
            await storage.createTextChunk({
              documentId: doc.id,
              content: chunk,
              embedding,
              chunkIndex: i,
            });
          }

          // Generate CLIP embeddings for images (if PDF)
          if (isPDF && processed.images.length > 0) {
            let totalImageTokens = 0;
            for (let i = 0; i < processed.images.length; i++) {
              const imageBuffer = processed.images[i];
              
              // Use Jina CLIP to generate real visual embeddings (768-d)
              const { embedding, tokensUsed } = await generateImageEmbedding(imageBuffer);
              totalTokens += tokensUsed;
              totalImageTokens += tokensUsed;

              // Store image as base64 (encoded string) for simplicity
              const imagePath = `data:image/png;base64,${imageBuffer.toString("base64")}`;

              await storage.createImageEmbedding({
                documentId: doc.id,
                pageNumber: i + 1,
                imagePath,
                embedding,
              });
            }
            
            // Track image embedding usage separately for cost monitoring
            trackImageEmbeddingUsage(processed.images.length, totalImageTokens);
          }

          // Mark document as ready for queries
          await storage.updateDocumentStatus(doc.id, "ready");
          trackAPIUsage(totalTokens);

          console.log(`Document processed: ${filename} (${totalTokens} tokens)`);
        } catch (error) {
          console.error("Error processing document:", error);
          await storage.updateDocumentStatus(doc.id, "error");
        }
      });

      // Return immediately (don't wait for processing)
      res.json({
        success: true,
        documentId: doc.id,
        message: "Document uploaded and processing started",
      } as UploadResponse);
    } catch (error) {
      console.error("Upload error:", error);
      res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : "Upload failed",
      } as UploadResponse);
    }
  });

// ASK A QUESTION 
// * 1. Receives a question from the user
// * 2. Runs the RAG pipeline (find similar chunks, ask ChatGPT)
// * 3. Saves query + response to database
// * 4. Returns answer with sources

app.post("/api/query", async (req, res) => {
    try {
      const { query } = req.body;

      if (!query || typeof query !== "string") {
        return res.status(400).json({
          success: false,
          error: "Query is required",
        } as QueryResponse);
      }

      // Execute RAG with rate limiting (queued for cost control)
      const result = await apiQueue.add(async () => {
        checkCostLimits();
        const startTime = Date.now();
        const ragResult = await executeRAG(query);
        const responseTime = Date.now() - startTime;

        // Store query in database (for history/analytics)
        const queryRecord = await storage.createQuery({
          query,
          tokensUsed: ragResult.tokensUsed,
          responseTime,
        });

        // Store AI response in database
        const aiResponse = await storage.createAIResponse({
          queryId: queryRecord.id,
          answer: ragResult.answer,
          sources: ragResult.sources,
          tokensUsed: ragResult.tokensUsed,
          confidence: ragResult.confidence,
        });

        // Note: trackAPIUsage is already called in executeRAG, don't double-count

        return aiResponse;
      });

      res.json({
        success: true,
        response: result,
      } as QueryResponse);
    } catch (error) {
      console.error("Query error:", error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : "Query failed",
      } as QueryResponse);
    }
  });

// GET USAGE METRICS 
// * Returns metrics about API usage:
// * - Total queries made today
// * - Total tokens used
// * - Estimated cost
// * - Average response time
// * - Average confidence score

app.get("/api/metrics", async (_, res) => {
    try {
      const metrics = await storage.getMetrics();
      res.json(metrics);
    } catch (error) {
      console.error("Metrics error:", error);
      res.status(500).json({ error: "Failed to fetch metrics" });
    }
  });

  // LIST ALL DOCUMENTS
  app.get("/api/documents", async (_, res) => {
    try {
      const documents = await storage.getAllDocuments();
      res.json(documents);
    } catch (error) {
      console.error("Documents error:", error);
      res.status(500).json({ error: "Failed to fetch documents" });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
