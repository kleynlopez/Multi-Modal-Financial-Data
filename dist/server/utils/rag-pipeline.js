"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.executeRAG = executeRAG;
const openai_1 = __importDefault(require("openai"));
const storage_1 = require("./storage");
const embeddings_1 = require("./embeddings");
const rate_limiter_1 = require("./rate-limiter");
// RAG PIPELINE - THE BRAIN FOR ALL USER QUERIES 
// * HOW DUAL-EMBEDDING RAG WORKS:
// * 1. User asks: "Show me the revenue chart from Q3"
// * 2. We convert question to TWO vectors:
// *    - OpenAI embedding (1536-d) for text matching
// *    - Jina CLIP embedding (768-d) for image matching
// * 3. We search text chunks using text embedding (find relevant passages)
// * 4. We search images using CLIP embedding (find relevant charts/diagrams!)
// * 5. We FUSE the scores (normalize + combine 70% text, 30% image)
// * 6. We send top results to ChatGPT as "context"
// * 7. ChatGPT writes an answer based ONLY on that context
const openai = new openai_1.default({
    apiKey: process.env.OPENAI_API_KEY,
});
// DUAL EMBEDDING RAG 
// * 1. Check if we're under budget (cost limits)
// * 2. Convert user's question to TWO vectors (text + CLIP)
// * 3. Find similar text chunks using text embedding
// * 4. Find similar images using CLIP embedding
// * 5. Normalize scores and fuse results (70% text, 30% image)
// * 6. Combine top results into "context"
// * 7. Ask ChatGPT to answer using that context
// * 8. Calculate confidence based on fused similarity scores
// * 9. Return answer with sources
async function executeRAG(query) {
    // STEP 1: Check cost limits ON API (emergency brake)
    (0, rate_limiter_1.checkCostLimits)();
    // STEP 2: Generate DUAL embeddings (text + CLIP FOR IMAGES)
    const [textResult, clipResult] = await Promise.all([
        (0, embeddings_1.generateTextEmbedding)(query), // 1536-d for text matching
        (0, embeddings_1.generateClipTextEmbedding)(query), // 768-d for image matching
    ]);
    const queryTextEmbedding = textResult.embedding;
    const queryClipEmbedding = clipResult.embedding;
    const embeddingTokens = textResult.tokensUsed + clipResult.tokensUsed;
    // STEP 3: Find similar QUERY text chunks (using text embedding) TO ALL TEX WE'VE STORED
    const allTextChunks = await storage_1.storage.getAllTextChunks();
    const textSimilarities = allTextChunks.map((chunk) => ({
        chunk,
        similarity: (0, embeddings_1.cosineSimilarity)(queryTextEmbedding, chunk.embedding),
    }));
    // STEP 4: Find similar images (using CLIP embedding in CLIP space!)
    const allImages = await storage_1.storage.getAllImageEmbeddings();
    const imageSimilarities = allImages.map((img) => ({
        img,
        similarity: (0, embeddings_1.cosineSimilarity)(queryClipEmbedding, img.embedding),
    }));
    // STEP 5: Normalize and fuse scores TO CREATE ONE UNIFIED RANKING nd max scores for normalization (scale both to 0-1)
    const maxTextScore = Math.max(...textSimilarities.map(s => s.similarity), 0.001);
    const maxImageScore = Math.max(...imageSimilarities.map(s => s.similarity), 0.001);
    // Create unified candidates with fused scores
    const textCandidates = textSimilarities.map(item => ({
        type: 'text',
        chunk: item.chunk,
        rawScore: item.similarity,
        normalizedScore: item.similarity / maxTextScore,
        fusedScore: (item.similarity / maxTextScore) * 0.7, // 70% weight
    }));
    // Image candidates: 30% weight
    const imageCandidates = imageSimilarities.map(item => ({
        type: 'image',
        img: item.img,
        rawScore: item.similarity,
        normalizedScore: item.similarity / maxImageScore,
        fusedScore: (item.similarity / maxImageScore) * 0.3, // 30% weight
    }));
    // Combine all candidates and sort by fused score
    const allCandidates = [...textCandidates, ...imageCandidates];
    allCandidates.sort((a, b) => b.fusedScore - a.fusedScore);
    // Take top 12 results across BOTH modalities
    const topCandidates = allCandidates.slice(0, 12);
    // Separate back into text and images for context building
    let topTextChunks = topCandidates
        .filter(c => c.type === 'text')
        .slice(0, 10) // Max 10 text chunks
        .map(c => ({ chunk: c.chunk, similarity: c.rawScore, normalizedScore: c.normalizedScore }));
    const topImages = topCandidates
        .filter(c => c.type === 'image')
        .slice(0, 3) // Max 3 images (increased from 2 for better visual retrieval)
        .map(c => ({ img: c.img, similarity: c.rawScore, normalizedScore: c.normalizedScore }));
    // CRITICAL: Ensure we have at least 3 text chunks for context
    const MIN_TEXT_CHUNKS = 3;
    if (topTextChunks.length < MIN_TEXT_CHUNKS) {
        // Backfill with top text-only results not already included
        const existingTextIds = new Set(topTextChunks.map(t => t.chunk.id));
        const additionalText = textCandidates
            .filter(c => !existingTextIds.has(c.chunk.id))
            .slice(0, MIN_TEXT_CHUNKS - topTextChunks.length)
            .map(c => ({ chunk: c.chunk, similarity: c.rawScore, normalizedScore: c.normalizedScore }));
        topTextChunks = [...topTextChunks, ...additionalText];
    }
    // STEP 5: Combine all the relevant text into one big "context" to give ChatGPT
    const textContext = topTextChunks
        .map((item) => item.chunk.content)
        .join("\n\n");
    const imageDescriptions = topImages
        .map((item) => `[Image from page ${item.img.pageNumber}]`)
        .join("\n");
    const fullContext = `${textContext}\n\n${imageDescriptions}`;
    // STEP 6: Ask ChatGPT to answer using the context
    const systemPrompt = "You are a financial analyst AI assistant. Answer based on the provided financial data. Be concise and cite specific information from the sources.";
    const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
            { role: "system", content: systemPrompt },
            {
                role: "user",
                content: `Context:\n${fullContext}\n\nQuestion: ${query}\n\nProvide a concise answer based on the context above.`,
            },
        ],
        temperature: 0.3, // Low temperature = more factual, less creative
        max_tokens: 500, // Limit response length
    });
    const answer = completion.choices[0].message.content || "No answer generated";
    // Total tokens includes both prompt (input) and completion (output) tokens
    const chatTokens = completion.usage?.total_tokens || 0;
    const totalTokens = embeddingTokens + chatTokens;
    // Track API usage for cost monitoring
    (0, rate_limiter_1.trackAPIUsage)(totalTokens);
    // STEP 7: Calculate confidence score (using normalized fused scores)
    const avgTextSimilarity = topTextChunks.length > 0
        ? topTextChunks.reduce((sum, item) => sum + item.normalizedScore, 0) / topTextChunks.length
        : 0;
    const avgImageSimilarity = topImages.length > 0
        ? topImages.reduce((sum, item) => sum + item.normalizedScore, 0) / topImages.length
        : 0;
    // Calculate overall confidence (weighted average: 70% text, 30% images)
    const confidence = Math.min((avgTextSimilarity * 0.7 + avgImageSimilarity * 0.3) * 100, 95);
    // STEP 8: This tells the user WHERE the answer came from
    const sources = [];
    // Add text sources with metadata
    for (const item of topTextChunks) {
        const doc = await storage_1.storage.getDocument(item.chunk.documentId);
        if (doc) {
            sources.push({
                id: item.chunk.id,
                type: "text",
                content: item.chunk.content,
                similarity: item.similarity,
                metadata: {
                    documentId: doc.id,
                    filename: doc.filename,
                    chunkIndex: item.chunk.chunkIndex,
                },
            });
        }
    }
    // Add image sources with metadata
    for (const item of topImages) {
        const doc = await storage_1.storage.getDocument(item.img.documentId);
        if (doc) {
            sources.push({
                id: item.img.id,
                type: "image",
                content: item.img.imagePath,
                similarity: item.similarity,
                metadata: {
                    documentId: doc.id,
                    filename: doc.filename,
                    pageNumber: item.img.pageNumber,
                },
            });
        }
    }
    return {
        answer,
        sources,
        tokensUsed: totalTokens,
        confidence,
    };
}
