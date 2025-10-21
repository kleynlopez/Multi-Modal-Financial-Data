/////////////////////////////////////////////////////////
// this file is like the "Rule Book" for your 
// entire FinRAG app. It tells every part of your 
// system exactly what data should look like.
//Without this file, your frontend might expect one thing 
// and your backend sends something else.
/////////////////////////////////////////////////////////


import { z } from "zod"; //Helps us validate data types

// Document types, like a blue-print for what a document should look like
export const documentSchema = z.object({
    id: z.string(),
    filename: z.string(),
    uploadedAt: z.string(),
    type: z.enum(['pdf', 'transcript', 'audio']),
    textChunks: z.array(z.string()),
    imageCount: z.number(),
    status: z.enum(['processing', 'ready', 'error']),
    // Audio-specific metadata (optional)
    audioDuration: z.number().optional(), // Duration in seconds
    transcriptionCost: z.number().optional(), // Cost for Whisper API transcription
  });

// Cretaes a label for document so code knows what docs look like 
export type Document = z.infer<typeof documentSchema>;

//Creates smaller version of document schema for uplaods 
export const insertDocumentSchema = documentSchema.omit({ id: true, uploadedAt: true, status: true });
export type InsertDocument = z.infer<typeof insertDocumentSchema>;

// Text chunk with embedding for AI processing 
export const textChunkSchema = z.object({
    id: z.string(),
    documentId: z.string(),
    content: z.string(),
    embedding: z.array(z.number()),
    chunkIndex: z.number(),
  });

  export type TextChunk = z.infer<typeof textChunkSchema>;

  // Image embedding for AI processing
export const imageEmbeddingSchema = z.object({
    id: z.string(),
    documentId: z.string(),
    pageNumber: z.number(),
    imagePath: z.string(),
    embedding: z.array(z.number()),
  });
  
  export type ImageEmbedding = z.infer<typeof imageEmbeddingSchema>;

  // Query and results
export const querySchema = z.object({
    id: z.string(),
    query: z.string(),
    timestamp: z.string(),
    tokensUsed: z.number(),
    responseTime: z.number(),
  });
  
  export type Query = z.infer<typeof querySchema>;
  
  export const insertQuerySchema = z.object({
    query: z.string().min(1, "Query cannot be empty"),
  });
  
  export type InsertQuery = z.infer<typeof insertQuerySchema>;
  
  // Retrieved source
  export const retrievedSourceSchema = z.object({
    id: z.string(),
    type: z.enum(['text', 'image']),
    content: z.string(),
    similarity: z.number(),
    metadata: z.object({
      documentId: z.string(),
      filename: z.string(),
      pageNumber: z.number().optional(),
      chunkIndex: z.number().optional(),
    }),
  });
  
  export type RetrievedSource = z.infer<typeof retrievedSourceSchema>;
  
  // AI Response
  export const aiResponseSchema = z.object({
    id: z.string(),
    queryId: z.string(),
    answer: z.string(),
    sources: z.array(retrievedSourceSchema),
    tokensUsed: z.number(),
    confidence: z.number(),
  });
  
  export type AIResponse = z.infer<typeof aiResponseSchema>;
  
  // Usage metrics
  export const usageMetricsSchema = z.object({
    totalQueries: z.number(),
    totalTokens: z.number(),
    estimatedCost: z.number(),
    averageResponseTime: z.number(),
    averageConfidence: z.number(),
    todayQueries: z.number(),
    todayTokens: z.number(),
    todayWhisperMinutes: z.number().optional(), // Audio transcription minutes today
    todayWhisperCost: z.number().optional(), // Whisper API cost today
    todayImageCount: z.number().optional(), // Images processed today (NEW for Jina)
  });
  
  export type UsageMetrics = z.infer<typeof usageMetricsSchema>;
  
  // API request/response types
  export const uploadResponseSchema = z.object({
    success: z.boolean(),
    documentId: z.string().optional(),
    message: z.string().optional(),
  });
  
  export type UploadResponse = z.infer<typeof uploadResponseSchema>;
  
  export const queryResponseSchema = z.object({
    success: z.boolean(),
    response: aiResponseSchema.optional(),
    error: z.string().optional(),
  });
  
  export type QueryResponse = z.infer<typeof queryResponseSchema>;
  