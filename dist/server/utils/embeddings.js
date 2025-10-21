"use strict";
/////////////////////////////////////////////////////////
// This file creates embeddings for the text, images and audio
// We use this embeddings to find the closest match to the 
//users query in vector space 
/////////////////////////////////////////////////////////
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateTextEmbedding = generateTextEmbedding;
exports.generateImageEmbedding = generateImageEmbedding;
exports.generateClipTextEmbedding = generateClipTextEmbedding;
exports.cosineSimilarity = cosineSimilarity;
exports.countTokens = countTokens;
// necessary imports for embeddings 
const openai_1 = __importDefault(require("openai"));
const tiktoken_1 = require("tiktoken");
const rate_limiter_1 = require("./rate-limiter");
// Gets API key to use OpenAI
const openai = new openai_1.default({
    apiKey: process.env.OPENAI_API_KEY,
});
// Token encoder - counts how many "tokens" (word chunks) are in text
const encoder = (0, tiktoken_1.encoding_for_model)("text-embedding-3-small");
// Create embeddings for text 
async function generateTextEmbedding(text) {
    // Check cost limits before making API call
    (0, rate_limiter_1.checkCostLimits)();
    // Count tokens (for cost tracking)
    const tokens = encoder.encode(text);
    const tokensUsed = tokens.length;
    // Use queue for rate limiting and make API call
    const response = await rate_limiter_1.apiQueue.add(async () => {
        const result = await openai.embeddings.create({
            model: "text-embedding-3-small",
            input: text,
        });
        // Track usage for cost monitoring
        (0, rate_limiter_1.trackAPIUsage)(tokensUsed);
        return result;
    });
    return {
        embedding: response.data[0].embedding, // The vector (1536 numbers)
        tokensUsed, // How many tokens we used
        provider: "openai",
        model: "text-embedding-3-small",
        dimension: 1536,
    };
}
/**
* GENERATE IMAGE EMBEDDING (JINA CLIP)
* ------------------------------------
* Converts images into vectors using Jina CLIP - a real visual embedding model!
* Unlike the old text-based approach, this understands actual visual features like:
* - Charts, graphs, and diagrams
* - Tables and data visualizations
* - Document layouts and formatting
*
* LAYMAN: This is like having eyes that can see images and understand them.
* Instead of describing a chart with words, it directly "sees" the bars, lines,
* and colors, creating a 768-number fingerprint of what the image looks like.
*
* HOW IT WORKS:
* 1. Convert image buffer to base64 (a text representation of binary data)
* 2. Send to Jina CLIP API with the image data
* 3. Receive 768-dimensional vector that captures visual features
*
* @param imageBuffer - The image file as binary data
* @returns - Object with the 768-d vector and token count
*/
async function generateImageEmbedding(imageBuffer) {
    // Check cost limits before making API call
    (0, rate_limiter_1.checkCostLimits)();
    // Convert image to base64 format (required by Jina API)
    const base64Image = imageBuffer.toString('base64');
    const mimeType = 'image/png'; // PDFs are converted to PNG
    const dataUri = `data:${mimeType};base64,${base64Image}`;
    // Use queue for rate limiting and make API call
    const response = await rate_limiter_1.apiQueue.add(async () => {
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
    (0, rate_limiter_1.trackAPIUsage)(0, 1); // 0 tokens for OpenAI, 1 image for Jina
    return {
        embedding: response.data[0].embedding, // The vector (768 numbers)
        tokensUsed: response.usage?.total_tokens || 0, // Jina tokens used
        provider: "jina",
        model: "jina-clip-v1",
        dimension: 768,
    };
}
/**
 * GENERATE TEXT EMBEDDING FOR IMAGE QUERIES (JINA CLIP)
 * -----------------------------------------------------
 * When a user searches with text (e.g., "show me the revenue chart"),
 * we need to convert their query into the SAME vector space as image embeddings.
 * This allows text queries to match against visual content!
 *
 * LAYMAN: Imagine you're looking for a red shirt in a closet.
 * Your eyes and the shirt need to "speak the same language" (both understand "red").
 * Here, we convert text into the same 768-number format as images,
 * so we can find visually similar images using text descriptions.
 *
 * @param text - The search query (e.g., "bar chart showing Q3 revenue")
 * @returns - Object with 768-d vector in CLIP space
 */
async function generateClipTextEmbedding(text) {
    // Check cost limits before making API call
    (0, rate_limiter_1.checkCostLimits)();
    // Use queue for rate limiting and make API call
    const response = await rate_limiter_1.apiQueue.add(async () => {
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
    (0, rate_limiter_1.trackAPIUsage)(Math.ceil(tokensUsed), 0);
    return {
        embedding: response.data[0].embedding, // The vector (768 numbers, same space as images!)
        tokensUsed, // Token cost (for budget tracking)
        provider: "jina",
        model: "jina-clip-v1",
        dimension: 768,
    };
}
/**
 * COSINE SIMILARITY
 * -----------------
 * Compares two vectors to see how similar they are.
 * Returns a number from 0 (totally different) to 1 (identical).
 *
 * LAYMAN: This is like measuring the angle between two arrows.
 * If they point in the same direction, they're similar (close to 1).
 * If they point opposite directions, they're different (close to 0).
 *
 * MATH EXPLANATION:
 * - Dot product: Multiply corresponding numbers and add them up
 * - Magnitude: Square root of sum of squares (vector length)
 * - Cosine: Dot product divided by (magnitude A × magnitude B)
 *
 * @param a - First vector (array of numbers)
 * @param b - Second vector (array of numbers)
 * @returns - Similarity score from 0 to 1
 */
function cosineSimilarity(a, b) {
    if (a.length !== b.length) {
        throw new Error("Vectors must have the same length");
    }
    let dotProduct = 0; // Sum of (a[i] × b[i])
    let normA = 0; // Sum of (a[i]²)
    let normB = 0; // Sum of (b[i]²)
    for (let i = 0; i < a.length; i++) {
        dotProduct += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    normA = Math.sqrt(normA); // Magnitude of vector A
    normB = Math.sqrt(normB); // Magnitude of vector B
    if (normA === 0 || normB === 0) {
        return 0; // Can't divide by zero
    }
    return dotProduct / (normA * normB); // Cosine similarity
}
/**
 * COUNT TOKENS
 * ------------
 * Counts how many "tokens" are in a piece of text.
 * Tokens are like words, but slightly different (e.g., "running" = 2 tokens).
 *
 * LAYMAN: This tells us how much text costs to process.
 * More tokens = more money spent on OpenAI.
 *
 * @param text - The text to count
 * @returns - Number of tokens
 */
function countTokens(text) {
    const tokens = encoder.encode(text);
    return tokens.length;
}
