"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerRoutes = registerRoutes;
const http_1 = require("http");
const multer_1 = __importDefault(require("multer"));
const storage_1 = require("./utils/storage");
const pdf_processor_1 = require("./utils/pdf-processor");
const audio_processor_1 = require("./audio-processor");
const embeddings_1 = require("./utils/embeddings");
const rag_pipeline_1 = require("./utils/rag-pipeline");
const rate_limiter_1 = require("./utils/rate-limiter");
// Tells server to store uploaded files in memory
const upload = (0, multer_1.default)({ storage: multer_1.default.memoryStorage() });
async function registerRoutes(app) {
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
                });
            }
            const filename = req.file.originalname;
            const isPDF = filename.toLowerCase().endsWith(".pdf");
            const isText = filename.toLowerCase().endsWith(".txt");
            const isAudio = (0, audio_processor_1.isAudioFile)(filename);
            // Only accept PDF, TXT, or AUDIO files
            if (!isPDF && !isText && !isAudio) {
                return res.status(400).json({
                    success: false,
                    message: "Only PDF, TXT, and audio files (.mp3, .wav, .m4a, .webm) are supported",
                });
            }
            // Determine document type
            let docType;
            if (isPDF)
                docType = "pdf";
            else if (isAudio)
                docType = "audio";
            else
                docType = "transcript";
            // Create document record in database
            const doc = await storage_1.storage.createDocument({
                filename,
                type: docType,
                textChunks: [],
                imageCount: 0,
            });
            // Process file asynchronously (in the background)
            rate_limiter_1.apiQueue.add(async () => {
                try {
                    // Make sure we're not over budget before processing
                    (0, rate_limiter_1.checkCostLimits)();
                    // Process based on file type
                    let processed;
                    let audioDuration;
                    let transcriptionCost;
                    if (isAudio) {
                        // Process audio file - transcribe with Whisper
                        const audioResult = await (0, audio_processor_1.processAudio)(req.file.buffer, filename);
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
                            (0, rate_limiter_1.trackWhisperUsage)(audioDuration, transcriptionCost);
                            console.log(`Audio transcribed: ${filename} (${audioDuration.toFixed(2)}s, $${transcriptionCost.toFixed(4)})`);
                        }
                    }
                    else if (isPDF) {
                        processed = await (0, pdf_processor_1.processPDF)(req.file.buffer);
                    }
                    else {
                        const text = req.file.buffer.toString("utf-8");
                        processed = await (0, pdf_processor_1.processTranscript)(text);
                    }
                    // Update document with audio metadata if applicable
                    if (audioDuration !== undefined && transcriptionCost !== undefined) {
                        await storage_1.storage.updateDocumentMetadata(doc.id, {
                            audioDuration,
                            transcriptionCost,
                        });
                    }
                    // Generate embeddings for text chunks
                    let totalTokens = 0;
                    for (let i = 0; i < processed.textChunks.length; i++) {
                        const chunk = processed.textChunks[i];
                        const { embedding, tokensUsed } = await (0, embeddings_1.generateTextEmbedding)(chunk);
                        totalTokens += tokensUsed;
                        // Save chunk + embedding to database
                        await storage_1.storage.createTextChunk({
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
                            const { embedding, tokensUsed } = await (0, embeddings_1.generateImageEmbedding)(imageBuffer);
                            totalTokens += tokensUsed;
                            totalImageTokens += tokensUsed;
                            // Store image as base64 (encoded string) for simplicity
                            const imagePath = `data:image/png;base64,${imageBuffer.toString("base64")}`;
                            await storage_1.storage.createImageEmbedding({
                                documentId: doc.id,
                                pageNumber: i + 1,
                                imagePath,
                                embedding,
                            });
                        }
                        // Track image embedding usage separately for cost monitoring
                        (0, rate_limiter_1.trackImageEmbeddingUsage)(processed.images.length, totalImageTokens);
                    }
                    // Mark document as ready for queries
                    await storage_1.storage.updateDocumentStatus(doc.id, "ready");
                    (0, rate_limiter_1.trackAPIUsage)(totalTokens);
                    console.log(`Document processed: ${filename} (${totalTokens} tokens)`);
                }
                catch (error) {
                    console.error("Error processing document:", error);
                    await storage_1.storage.updateDocumentStatus(doc.id, "error");
                }
            });
            // Return immediately (don't wait for processing)
            res.json({
                success: true,
                documentId: doc.id,
                message: "Document uploaded and processing started",
            });
        }
        catch (error) {
            console.error("Upload error:", error);
            res.status(500).json({
                success: false,
                message: error instanceof Error ? error.message : "Upload failed",
            });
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
                });
            }
            // Execute RAG with rate limiting (queued for cost control)
            const result = await rate_limiter_1.apiQueue.add(async () => {
                (0, rate_limiter_1.checkCostLimits)();
                const startTime = Date.now();
                const ragResult = await (0, rag_pipeline_1.executeRAG)(query);
                const responseTime = Date.now() - startTime;
                // Store query in database (for history/analytics)
                const queryRecord = await storage_1.storage.createQuery({
                    query,
                    tokensUsed: ragResult.tokensUsed,
                    responseTime,
                });
                // Store AI response in database
                const aiResponse = await storage_1.storage.createAIResponse({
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
            });
        }
        catch (error) {
            console.error("Query error:", error);
            res.status(500).json({
                success: false,
                error: error instanceof Error ? error.message : "Query failed",
            });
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
            const metrics = await storage_1.storage.getMetrics();
            res.json(metrics);
        }
        catch (error) {
            console.error("Metrics error:", error);
            res.status(500).json({ error: "Failed to fetch metrics" });
        }
    });
    // LIST ALL DOCUMENTS
    app.get("/api/documents", async (_, res) => {
        try {
            const documents = await storage_1.storage.getAllDocuments();
            res.json(documents);
        }
        catch (error) {
            console.error("Documents error:", error);
            res.status(500).json({ error: "Failed to fetch documents" });
        }
    });
    const httpServer = (0, http_1.createServer)(app);
    return httpServer;
}
