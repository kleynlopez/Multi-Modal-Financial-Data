"use strict";
/////////////////////////////////////////////////////////
// This file is responsible for handling all the storage 
// related logic for your application.
/////////////////////////////////////////////////////////
Object.defineProperty(exports, "__esModule", { value: true });
exports.storage = exports.MemStorage = void 0;
const crypto_1 = require("crypto");
const rate_limiter_1 = require("./rate-limiter");
// Creates like empty storage container "maps" with all the functions from IStorage
class MemStorage {
    constructor() {
        this.documents = new Map();
        this.textChunks = new Map();
        this.imageEmbeddings = new Map();
        this.queries = new Map();
        this.aiResponses = new Map();
    }
    /// The next functions are like the cabinet operations for different 
    ///types of data. They create documents, Read, update
    // Documents
    async createDocument(doc) {
        const id = (0, crypto_1.randomUUID)();
        const document = {
            ...doc,
            id,
            uploadedAt: new Date().toISOString(),
            status: "processing",
        };
        this.documents.set(id, document);
        return document;
    }
    async getDocument(id) {
        return this.documents.get(id);
    }
    async getAllDocuments() {
        return Array.from(this.documents.values());
    }
    async updateDocumentStatus(id, status) {
        const doc = this.documents.get(id);
        if (doc) {
            doc.status = status;
            this.documents.set(id, doc);
        }
    }
    async updateDocumentMetadata(id, metadata) {
        const doc = this.documents.get(id);
        if (doc) {
            if (metadata.audioDuration !== undefined) {
                doc.audioDuration = metadata.audioDuration;
            }
            if (metadata.transcriptionCost !== undefined) {
                doc.transcriptionCost = metadata.transcriptionCost;
            }
            this.documents.set(id, doc);
        }
    }
    // Text Chunks
    async createTextChunk(chunk) {
        const id = (0, crypto_1.randomUUID)();
        const textChunk = { ...chunk, id };
        this.textChunks.set(id, textChunk);
        return textChunk;
    }
    async getTextChunksByDocument(documentId) {
        return Array.from(this.textChunks.values()).filter((chunk) => chunk.documentId === documentId);
    }
    async getAllTextChunks() {
        return Array.from(this.textChunks.values());
    }
    // Image Embeddings
    async createImageEmbedding(img) {
        const id = (0, crypto_1.randomUUID)();
        const imageEmbedding = { ...img, id };
        this.imageEmbeddings.set(id, imageEmbedding);
        return imageEmbedding;
    }
    async getImageEmbeddingsByDocument(documentId) {
        return Array.from(this.imageEmbeddings.values()).filter((img) => img.documentId === documentId);
    }
    async getAllImageEmbeddings() {
        return Array.from(this.imageEmbeddings.values());
    }
    // Queries
    async createQuery(query) {
        const id = (0, crypto_1.randomUUID)();
        const queryRecord = {
            ...query,
            id,
            timestamp: new Date().toISOString(),
        };
        this.queries.set(id, queryRecord);
        return queryRecord;
    }
    async getAllQueries() {
        return Array.from(this.queries.values());
    }
    // AI Responses
    async createAIResponse(response) {
        const id = (0, crypto_1.randomUUID)();
        const aiResponse = { ...response, id };
        this.aiResponses.set(id, aiResponse);
        return aiResponse;
    }
    async getAIResponse(queryId) {
        return Array.from(this.aiResponses.values()).find((response) => response.queryId === queryId);
    }
    // Metrics
    async getMetrics() {
        const queries = Array.from(this.queries.values());
        const responses = Array.from(this.aiResponses.values());
        const totalQueries = queries.length;
        const totalTokens = queries.reduce((sum, q) => sum + q.tokensUsed, 0);
        const averageResponseTime = totalQueries > 0
            ? queries.reduce((sum, q) => sum + q.responseTime, 0) / totalQueries
            : 0;
        const averageConfidence = responses.length > 0
            ? responses.reduce((sum, r) => sum + r.confidence, 0) / responses.length
            : 0;
        const today = new Date().toISOString().split("T")[0];
        const todayQueries = queries.filter((q) => q.timestamp.startsWith(today)).length;
        const todayTokens = queries
            .filter((q) => q.timestamp.startsWith(today))
            .reduce((sum, q) => sum + q.tokensUsed, 0);
        // Get Whisper API usage from rate limiter
        const dailyUsage = (0, rate_limiter_1.getDailyUsage)();
        // Returns relevant data so UI can display it
        return {
            totalQueries,
            totalTokens,
            estimatedCost: dailyUsage.estimatedCost, // Use rate limiter's total cost calculation
            averageResponseTime,
            averageConfidence,
            todayQueries,
            todayTokens,
            todayWhisperMinutes: dailyUsage.whisperMinutes,
            todayWhisperCost: dailyUsage.whisperCost,
            todayImageCount: dailyUsage.imageCount, // NEW: Add image count from rate limiter
        };
    }
}
exports.MemStorage = MemStorage;
// Makes the storage class "On" and avaialble for use 
exports.storage = new MemStorage();
