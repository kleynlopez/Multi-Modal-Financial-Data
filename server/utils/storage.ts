/////////////////////////////////////////////////////////
// This file is responsible for handling all the storage 
// related logic for your application.
/////////////////////////////////////////////////////////

// Importing the datatype bluprints we created so we can use them 
import {
  type Document,
  type TextChunk,
  type ImageEmbedding,
  type Query,
  type AIResponse,
  type UsageMetrics,
} from "@/shared/schema";
import { randomUUID } from "crypto";
import { getDailyUsage } from "./rate-limiter";

// Create in-memory storage, stores info while app is running 
export interface IStorage {
    // Documents
    createDocument(doc: Omit<Document, "id" | "uploadedAt" | "status">): Promise<Document>;
    getDocument(id: string): Promise<Document | undefined>;
    getAllDocuments(): Promise<Document[]>;
    updateDocumentStatus(id: string, status: Document["status"]): Promise<void>;
    updateDocumentMetadata(id: string, metadata: { audioDuration?: number; transcriptionCost?: number }): Promise<void>;
  
    // Text Chunks
    createTextChunk(chunk: Omit<TextChunk, "id">): Promise<TextChunk>;
    getTextChunksByDocument(documentId: string): Promise<TextChunk[]>;
    getAllTextChunks(): Promise<TextChunk[]>;
  
    // Image Embeddings
    createImageEmbedding(img: Omit<ImageEmbedding, "id">): Promise<ImageEmbedding>;
    getImageEmbeddingsByDocument(documentId: string): Promise<ImageEmbedding[]>;
    getAllImageEmbeddings(): Promise<ImageEmbedding[]>;
  
    // Queries
    createQuery(query: Omit<Query, "id" | "timestamp">): Promise<Query>;
    getAllQueries(): Promise<Query[]>;
  
    // AI Responses
    createAIResponse(response: Omit<AIResponse, "id">): Promise<AIResponse>;
    getAIResponse(queryId: string): Promise<AIResponse | undefined>;
  
    // Metrics
    getMetrics(): Promise<UsageMetrics>;
  }

  // Creates like empty storage container "maps" with all the functions from IStorage
  export class MemStorage implements IStorage {
    private documents: Map<string, Document> = new Map();
    private textChunks: Map<string, TextChunk> = new Map();
    private imageEmbeddings: Map<string, ImageEmbedding> = new Map();
    private queries: Map<string, Query> = new Map();
    private aiResponses: Map<string, AIResponse> = new Map();

  /// The next functions are like the cabinet operations for different 
  ///types of data. They create documents, Read, update

  // Documents
  async createDocument(doc: Omit<Document, "id" | "uploadedAt" | "status">): Promise<Document> {
    const id = randomUUID();
    const document: Document = {
      ...doc,
      id,
      uploadedAt: new Date().toISOString(),
      status: "processing",
    };
    this.documents.set(id, document);
    return document;
  }

  async getDocument(id: string): Promise<Document | undefined> {
    return this.documents.get(id);
  }

  async getAllDocuments(): Promise<Document[]> {
    return Array.from(this.documents.values());
  }

  async updateDocumentStatus(id: string, status: Document["status"]): Promise<void> {
    const doc = this.documents.get(id);
    if (doc) {
      doc.status = status;
      this.documents.set(id, doc);
    }
  }

  async updateDocumentMetadata(id: string, metadata: { audioDuration?: number; transcriptionCost?: number }): Promise<void> {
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
  async createTextChunk(chunk: Omit<TextChunk, "id">): Promise<TextChunk> {
    const id = randomUUID();
    const textChunk: TextChunk = { ...chunk, id };
    this.textChunks.set(id, textChunk);
    return textChunk;
  }

  async getTextChunksByDocument(documentId: string): Promise<TextChunk[]> {
    return Array.from(this.textChunks.values()).filter(
      (chunk) => chunk.documentId === documentId
    );
  }

  async getAllTextChunks(): Promise<TextChunk[]> {
    return Array.from(this.textChunks.values());
  }

  // Image Embeddings
  async createImageEmbedding(img: Omit<ImageEmbedding, "id">): Promise<ImageEmbedding> {
    const id = randomUUID();
    const imageEmbedding: ImageEmbedding = { ...img, id };
    this.imageEmbeddings.set(id, imageEmbedding);
    return imageEmbedding;
  }

  async getImageEmbeddingsByDocument(documentId: string): Promise<ImageEmbedding[]> {
    return Array.from(this.imageEmbeddings.values()).filter(
      (img) => img.documentId === documentId
    );
  }

  async getAllImageEmbeddings(): Promise<ImageEmbedding[]> {
    return Array.from(this.imageEmbeddings.values());
  }

  // Queries
  async createQuery(query: Omit<Query, "id" | "timestamp">): Promise<Query> {
    const id = randomUUID();
    const queryRecord: Query = {
      ...query,
      id,
      timestamp: new Date().toISOString(),
    };
    this.queries.set(id, queryRecord);
    return queryRecord;
  }

  async getAllQueries(): Promise<Query[]> {
    return Array.from(this.queries.values());
  }

  // AI Responses
  async createAIResponse(response: Omit<AIResponse, "id">): Promise<AIResponse> {
    const id = randomUUID();
    const aiResponse: AIResponse = { ...response, id };
    this.aiResponses.set(id, aiResponse);
    return aiResponse;
  }

  async getAIResponse(queryId: string): Promise<AIResponse | undefined> {
    return Array.from(this.aiResponses.values()).find(
      (response) => response.queryId === queryId
    );
  }

  // Metrics
  async getMetrics(): Promise<UsageMetrics> {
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
    const dailyUsage = getDailyUsage();
    
    // Returns relevant data so UI can display it
    return {
      totalQueries,
      totalTokens,
      estimatedCost: dailyUsage.estimatedCost,  // Use rate limiter's total cost calculation
      averageResponseTime,
      averageConfidence,
      todayQueries,
      todayTokens,
      todayWhisperMinutes: dailyUsage.whisperMinutes,
      todayWhisperCost: dailyUsage.whisperCost,
      todayImageCount: dailyUsage.imageCount,  // NEW: Add image count from rate limiter
    };
  }
}

// Makes the storage class "On" and avaialble for use 
export const storage = new MemStorage();