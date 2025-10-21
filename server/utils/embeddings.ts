/////////////////////////////////////////////////////////
// This file creates embeddings for the text, images and audio
// We use this embeddings to find the closest match to the 
//users query in vector space 
/////////////////////////////////////////////////////////

// necessary imports for embeddings 
import OpenAI from "openai";
import { encoding_for_model } from "tiktoken";
import { apiQueue, trackAPIUsage, checkCostLimits } from './rate-limiter';

// Gets API key to use OpenAI
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  // Token encoder - counts how many "tokens" (word chunks) are in text
const encoder = encoding_for_model("text-embedding-3-small");

export interface EmbeddingResult {
  embedding: number[];   // The vector (array of 1536 or 768 numbers)
  tokensUsed: number;    // How many tokens we used (for cost tracking)
  provider?: string;     // "openai" or "jina"
  model?: string;        // Model name used
  dimension?: number;    // Vector dimension (1536 for OpenAI, 768 for Jina)
}

// Create embeddings for text 
export async function generateTextEmbedding(text: string): Promise<EmbeddingResult> {
    // Check cost limits before making API call
    checkCostLimits();
    
    // Count tokens (for cost tracking)
    const tokens = encoder.encode(text);
    const tokensUsed = tokens.length;
  
    // Use queue for rate limiting and make API call
    const response = await apiQueue.add(async () => {
      const result = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: text,
      });
      
      // Track usage for cost monitoring
      trackAPIUsage(tokensUsed);
      
      return result;
    });
  
    return {
      embedding: response.data[0].embedding,  // The vector (1536 numbers)
      tokensUsed,                              // How many tokens we used
      provider: "openai",
      model: "text-embedding-3-small",
      dimension: 1536,
    };
  }

 // GENERATE IMAGE EMBEDDINGS USING JINA CLIP API
export async function generateImageEmbedding(imageBuffer: Buffer): Promise<EmbeddingResult> {
    // Check cost limits before making API call
    checkCostLimits();
    
    // Convert image to base64 format (required by Jina API)
    const base64Image = imageBuffer.toString('base64');
    const mimeType = 'image/png'; // PDFs are converted to PNG
    const dataUri = `data:${mimeType};base64,${base64Image}`;
  
    // Use queue for rate limiting and make API call
    const response = await apiQueue.add(async () => {
      const result = await fetch('https://api.jina.ai/v1/embeddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.JINA_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'jina-clip-v1',
          input: [{ image: dataUri }], // Send as image input
        }),
      });
    
      if (!result.ok) {
        const errorText = await result.text();
        throw new Error(`Jina CLIP API error: ${result.status} - ${errorText}`);
      }
    
      return await result.json();
    });
  
    // Track image usage (1 image processed)
    trackAPIUsage(0, 1);  // 0 tokens for OpenAI, 1 image for Jina
  
    return {
      embedding: response.data[0].embedding,  // The vector (768 numbers)
      tokensUsed: response.usage?.total_tokens || 0,  // Jina tokens used
      provider: "jina",
      model: "jina-clip-v1",
      dimension: 768,
    };
  }
  
  // GENERATE TEXT EMBEDDINGS FOR IMAGE QUERIES USING JINA API
  export async function generateClipTextEmbedding(text: string): Promise<EmbeddingResult> {
    // Check cost limits before making API call
    checkCostLimits();
    
    // Use queue for rate limiting and make API call
    const response = await apiQueue.add(async () => {
      const result = await fetch('https://api.jina.ai/v1/embeddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.JINA_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'jina-clip-v1',
          input: [text], // Send as text input
        }),
      });
    
      if (!result.ok) {
        const errorText = await result.text();
        throw new Error(`Jina CLIP API error: ${result.status} - ${errorText}`);
      }
    
      return await result.json();
    });
    
    // CLIP text embeddings consume tokens - track them as tokens not images
    const tokensUsed = response.usage?.total_tokens || Math.ceil(text.split(' ').length * 1.1);
    
    // Track as token usage since it's text processing (not image processing)
    trackAPIUsage(Math.ceil(tokensUsed), 0);
  
    return {
      embedding: response.data[0].embedding,  // The vector (768 numbers, same space as images!)
      tokensUsed,                              // Token cost (for budget tracking)
      provider: "jina",
      model: "jina-clip-v1",
      dimension: 768,
    };
  }
  
  // COMPARES TWO VECTOR EMBEDDINGS USING COSINE SIMILARITY TO 
  // SEE HOW SIMILAR THEY ARE IN VECTOR SPACE 
  export function cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) {
      throw new Error("Vectors must have the same length");
    }
  
    let dotProduct = 0;    // Sum of (a[i] × b[i])
    let normA = 0;         // Sum of (a[i]²)
    let normB = 0;         // Sum of (b[i]²)
  
    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
  
    normA = Math.sqrt(normA);  // Magnitude of vector A
    normB = Math.sqrt(normB);  // Magnitude of vector B
  
    if (normA === 0 || normB === 0) {
      return 0;  // Can't divide by zero
    }
  
    return dotProduct / (normA * normB);  // Cosine similarity
  }
  
  // COUNTS TOKENS IN TEXT
  export function countTokens(text: string): number {
    const tokens = encoder.encode(text);
    return tokens.length;
  }
