"use strict";
/////////////////////////////////////////////////////////
// this file is like the "Rule Book" for your 
// entire FinRAG app. It tells every part of your 
// system exactly what data should look like.
//Without this file, your frontend might expect one thing 
// and your backend sends something else.
/////////////////////////////////////////////////////////
Object.defineProperty(exports, "__esModule", { value: true });
exports.queryResponseSchema = exports.uploadResponseSchema = exports.usageMetricsSchema = exports.aiResponseSchema = exports.retrievedSourceSchema = exports.insertQuerySchema = exports.querySchema = exports.imageEmbeddingSchema = exports.textChunkSchema = exports.insertDocumentSchema = exports.documentSchema = void 0;
const zod_1 = require("zod"); //Helps us validate data types
// Document types, like a blue-print for what a document should look like
exports.documentSchema = zod_1.z.object({
    id: zod_1.z.string(),
    filename: zod_1.z.string(),
    uploadedAt: zod_1.z.string(),
    type: zod_1.z.enum(['pdf', 'transcript', 'audio']),
    textChunks: zod_1.z.array(zod_1.z.string()),
    imageCount: zod_1.z.number(),
    status: zod_1.z.enum(['processing', 'ready', 'error']),
    // Audio-specific metadata (optional)
    audioDuration: zod_1.z.number().optional(), // Duration in seconds
    transcriptionCost: zod_1.z.number().optional(), // Cost for Whisper API transcription
});
//Creates smaller version of document schema for uplaods 
exports.insertDocumentSchema = exports.documentSchema.omit({ id: true, uploadedAt: true, status: true });
// Text chunk with embedding for AI processing 
exports.textChunkSchema = zod_1.z.object({
    id: zod_1.z.string(),
    documentId: zod_1.z.string(),
    content: zod_1.z.string(),
    embedding: zod_1.z.array(zod_1.z.number()),
    chunkIndex: zod_1.z.number(),
});
// Image embedding for AI processing
exports.imageEmbeddingSchema = zod_1.z.object({
    id: zod_1.z.string(),
    documentId: zod_1.z.string(),
    pageNumber: zod_1.z.number(),
    imagePath: zod_1.z.string(),
    embedding: zod_1.z.array(zod_1.z.number()),
});
// Query and results
exports.querySchema = zod_1.z.object({
    id: zod_1.z.string(),
    query: zod_1.z.string(),
    timestamp: zod_1.z.string(),
    tokensUsed: zod_1.z.number(),
    responseTime: zod_1.z.number(),
});
exports.insertQuerySchema = zod_1.z.object({
    query: zod_1.z.string().min(1, "Query cannot be empty"),
});
// Retrieved source
exports.retrievedSourceSchema = zod_1.z.object({
    id: zod_1.z.string(),
    type: zod_1.z.enum(['text', 'image']),
    content: zod_1.z.string(),
    similarity: zod_1.z.number(),
    metadata: zod_1.z.object({
        documentId: zod_1.z.string(),
        filename: zod_1.z.string(),
        pageNumber: zod_1.z.number().optional(),
        chunkIndex: zod_1.z.number().optional(),
    }),
});
// AI Response
exports.aiResponseSchema = zod_1.z.object({
    id: zod_1.z.string(),
    queryId: zod_1.z.string(),
    answer: zod_1.z.string(),
    sources: zod_1.z.array(exports.retrievedSourceSchema),
    tokensUsed: zod_1.z.number(),
    confidence: zod_1.z.number(),
});
// Usage metrics
exports.usageMetricsSchema = zod_1.z.object({
    totalQueries: zod_1.z.number(),
    totalTokens: zod_1.z.number(),
    estimatedCost: zod_1.z.number(),
    averageResponseTime: zod_1.z.number(),
    averageConfidence: zod_1.z.number(),
    todayQueries: zod_1.z.number(),
    todayTokens: zod_1.z.number(),
    todayWhisperMinutes: zod_1.z.number().optional(), // Audio transcription minutes today
    todayWhisperCost: zod_1.z.number().optional(), // Whisper API cost today
    todayImageCount: zod_1.z.number().optional(), // Images processed today (NEW for Jina)
});
// API request/response types
exports.uploadResponseSchema = zod_1.z.object({
    success: zod_1.z.boolean(),
    documentId: zod_1.z.string().optional(),
    message: zod_1.z.string().optional(),
});
exports.queryResponseSchema = zod_1.z.object({
    success: zod_1.z.boolean(),
    response: exports.aiResponseSchema.optional(),
    error: zod_1.z.string().optional(),
});
