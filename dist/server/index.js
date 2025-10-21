/////////////////////////////////////////////////////////
// Main Server Entry Point - Express.js server setup
// This file starts the Express server with all middleware
// and connects the API routes for the FinRAG system
/////////////////////////////////////////////////////////
// Load environment variables first
require('dotenv/config');
console.log('🚀 Starting FinRAG server...');
// Use require() for better compatibility
const express = require('express');
const cors = require('cors');
const multer = require('multer');
// Setup multer for file uploads
const upload = multer({ storage: multer.memoryStorage() });
// Import utilities with require() for compatibility
const path = require('path');
let storage, processPDF, processTranscript, processAudio, isAudioFile, generateTextEmbedding, generateImageEmbedding, executeRAG, apiQueue, trackAPIUsage, trackWhisperUsage, trackImageEmbeddingUsage, checkCostLimits;
// Function to load utilities with proper error handling per module
function loadUtilities() {
    let loadedCount = 0;
    const totalModules = 6;
    try {
        console.log('🔄 Starting utility loading...');
        console.log('Working directory:', process.cwd());
        console.log('__dirname:', __dirname);
        // Use absolute paths for better module resolution
        const serverUtilsPath = path.resolve(__dirname, 'utils');
        const serverPath = path.resolve(__dirname);
        // Try loading each utility individually to identify which one fails
        try {
            console.log('Loading rate-limiter...');
            const rateLimiterPath = path.join(serverUtilsPath, 'rate-limiter');
            console.log('Loading from:', rateLimiterPath);
            const rateLimiter = require(rateLimiterPath);
            apiQueue = rateLimiter.apiQueue;
            trackAPIUsage = rateLimiter.trackAPIUsage;
            trackWhisperUsage = rateLimiter.trackWhisperUsage;
            trackImageEmbeddingUsage = rateLimiter.trackImageEmbeddingUsage;
            checkCostLimits = rateLimiter.checkCostLimits;
            loadedCount++;
            console.log('✅ rate-limiter loaded');
        }
        catch (e) {
            console.warn('❌ rate-limiter failed:', e.message);
            throw e; // Stop here since other modules depend on it
        }
        try {
            console.log('Loading embeddings...');
            const embeddingsPath = path.join(serverUtilsPath, 'embeddings');
            const embeddings = require(embeddingsPath);
            generateTextEmbedding = embeddings.generateTextEmbedding;
            generateImageEmbedding = embeddings.generateImageEmbedding;
            loadedCount++;
            console.log('✅ embeddings loaded');
        }
        catch (e) {
            console.warn('❌ embeddings failed:', e.message);
            throw e;
        }
        try {
            console.log('Loading storage...');
            const storagePath = path.join(serverUtilsPath, 'storage');
            storage = require(storagePath).storage;
            loadedCount++;
            console.log('✅ storage loaded');
        }
        catch (e) {
            console.warn('❌ storage failed:', e.message);
            throw e;
        }
        try {
            console.log('Loading pdf-processor...');
            const pdfProcessorPath = path.join(serverUtilsPath, 'pdf-processor');
            const pdfProcessor = require(pdfProcessorPath);
            processPDF = pdfProcessor.processPDF;
            processTranscript = pdfProcessor.processTranscript;
            loadedCount++;
            console.log('✅ pdf-processor loaded');
        }
        catch (e) {
            console.warn('❌ pdf-processor failed:', e.message);
            throw e;
        }
        try {
            console.log('Loading audio-processor...');
            const audioProcessorPath = path.join(serverPath, 'audio-processor');
            const audioProcessor = require(audioProcessorPath);
            processAudio = audioProcessor.processAudio;
            isAudioFile = audioProcessor.isAudioFile;
            loadedCount++;
            console.log('✅ audio-processor loaded');
        }
        catch (e) {
            console.warn('❌ audio-processor failed:', e.message);
            throw e;
        }
        try {
            console.log('Loading rag-pipeline...');
            const ragPipelinePath = path.join(serverUtilsPath, 'rag-pipeline');
            const ragPipeline = require(ragPipelinePath);
            executeRAG = ragPipeline.executeRAG;
            loadedCount++;
            console.log('✅ rag-pipeline loaded');
        }
        catch (e) {
            console.warn('❌ rag-pipeline failed:', e.message);
            throw e;
        }
        console.log(`✅ All utilities loaded successfully (${loadedCount}/${totalModules})`);
        return true;
    }
    catch (error) {
        console.warn(`⚠️ Utilities loading failed at ${loadedCount}/${totalModules} modules`);
        console.warn('Error details:', error.message);
        return false;
    }
}
async function startServer() {
    const app = express();
    const PORT = process.env.PORT || 5000;
    // Load utilities first
    const utilitiesLoaded = loadUtilities();
    // Middleware
    app.use(cors());
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    // Basic health endpoint (always available)
    app.get('/health', (_, res) => {
        res.json({
            status: 'ok',
            timestamp: new Date().toISOString(),
            environment: process.env.NODE_ENV || 'development'
        });
    });
    // Setup routes based on available utilities
    const hasFullRoutes = utilitiesLoaded && storage && processPDF && executeRAG;
    if (hasFullRoutes) {
        console.log('📋 Setting up full RAG routes...');
        // GET /api/documents - List all documents
        app.get('/api/documents', async (_, res) => {
            try {
                const docs = await storage.getAllDocuments();
                res.json(docs);
            }
            catch (error) {
                console.error('Error fetching documents:', error);
                res.status(500).json({ error: 'Failed to fetch documents' });
            }
        });
        // GET /api/metrics - Get usage statistics
        app.get('/api/metrics', async (_, res) => {
            try {
                const metrics = await storage.getMetrics();
                res.json(metrics);
            }
            catch (error) {
                console.error('Error fetching metrics:', error);
                res.status(500).json({ error: 'Failed to fetch metrics' });
            }
        });
        // POST /api/upload - Upload and process documents
        app.post('/api/upload', upload.single('file'), async (req, res) => {
            try {
                if (!req.file) {
                    return res.status(400).json({
                        success: false,
                        message: 'No file uploaded'
                    });
                }
                const filename = req.file.originalname;
                const isPDF = filename.toLowerCase().endsWith('.pdf');
                const isText = filename.toLowerCase().endsWith('.txt');
                const isAudio = isAudioFile(filename);
                if (!isPDF && !isText && !isAudio) {
                    return res.status(400).json({
                        success: false,
                        message: 'Only PDF, TXT, and audio files (.mp3, .wav, .m4a) are supported'
                    });
                }
                const docType = isPDF ? 'pdf' : (isAudio ? 'audio' : 'transcript');
                const doc = await storage.createDocument({
                    filename,
                    type: docType,
                    textChunks: [],
                    imageCount: 0,
                });
                // Start background processing
                apiQueue.add(async () => {
                    try {
                        checkCostLimits();
                        let processed, audioDuration, transcriptionCost;
                        if (isAudio) {
                            const result = await processAudio(req.file.buffer, filename);
                            processed = result;
                            audioDuration = result.audioDuration;
                            transcriptionCost = result.transcriptionCost;
                            if (audioDuration !== undefined && transcriptionCost !== undefined) {
                                trackWhisperUsage(audioDuration, transcriptionCost);
                            }
                        }
                        else if (isPDF) {
                            processed = await processPDF(req.file.buffer, filename);
                        }
                        else {
                            processed = await processTranscript(req.file.buffer, filename);
                        }
                        // Create text embeddings and chunks
                        for (const chunk of processed.textChunks) {
                            const embedding = await generateTextEmbedding(chunk.text);
                            await storage.createTextChunk({
                                documentId: doc.id,
                                chunkIndex: chunk.index,
                                text: chunk.text,
                                embedding: embedding.embedding,
                            });
                        }
                        // Create image embeddings for PDF pages
                        if (processed.imagePaths) {
                            for (const [index, imagePath] of processed.imagePaths.entries()) {
                                const embedding = await generateImageEmbedding(imagePath);
                                await storage.createImageEmbedding({
                                    documentId: doc.id,
                                    pageNumber: index + 1,
                                    imagePath,
                                    embedding: embedding.embedding,
                                });
                                trackImageEmbeddingUsage();
                            }
                        }
                        await storage.updateDocumentStatus(doc.id, 'ready');
                        console.log(`✅ Document ${doc.id} processed successfully`);
                    }
                    catch (error) {
                        console.error(`❌ Error processing document ${doc.id}:`, error);
                        await storage.updateDocumentStatus(doc.id, 'error');
                    }
                });
                res.json({
                    success: true,
                    message: `Document "${filename}" is being processed`,
                    documentId: doc.id
                });
            }
            catch (error) {
                console.error('Upload error:', error);
                res.status(500).json({
                    success: false,
                    message: 'Upload failed',
                    error: error.message
                });
            }
        });
        // POST /api/query - Execute RAG pipeline
        app.post('/api/query', async (req, res) => {
            try {
                const { query } = req.body;
                if (!query) {
                    return res.status(400).json({
                        success: false,
                        message: 'Query is required'
                    });
                }
                const result = await executeRAG(query);
                // Store query and response
                const queryRecord = await storage.createQuery({
                    query,
                    response: result.response,
                    sources: result.sources,
                    tokenCount: result.tokenCount,
                    cost: result.cost
                });
                res.json({
                    success: true,
                    response: result.response,
                    sources: result.sources,
                    queryId: queryRecord.id
                });
            }
            catch (error) {
                console.error('Query error:', error);
                res.status(500).json({
                    success: false,
                    message: 'Query failed',
                    error: error.message
                });
            }
        });
    }
    else {
        console.log('📋 Using basic endpoints only - some utilities not available');
        app.get('/api/documents', (_, res) => {
            res.json([]);
        });
        app.get('/api/metrics', (_, res) => {
            res.json({
                totalRequests: 0,
                totalTokens: 0,
                estimatedCost: 0,
                whisperMinutes: 0,
                whisperCost: 0,
                imageCount: 0,
                lastReset: new Date().toISOString()
            });
        });
        app.post('/api/upload', (_, res) => {
            res.json({ success: false, message: 'Upload not available - check server logs' });
        });
        app.post('/api/query', (req, res) => {
            res.json({
                success: false,
                response: "RAG pipeline not available - check server logs",
                sources: []
            });
        });
    }
    // Basic test endpoint
    app.get('/api/test', (_, res) => {
        res.json({
            message: 'Server is working!',
            timestamp: new Date().toISOString(),
            hasFullRoutes: !!hasFullRoutes
        });
    });
    const server = app.listen(PORT);
    // Error handling
    app.use((err, req, res, next) => {
        console.error('Server Error:', err);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
        });
    });
    server.on('error', (err) => {
        console.error('❌ Server error:', err);
        process.exit(1);
    });
    server.on('listening', () => {
        console.log(`🚀 FinRAG Server running on port ${PORT}`);
        console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
        console.log(`🔗 Health check: http://localhost:${PORT}/health`);
        if (hasFullRoutes) {
            console.log(`🔗 Full RAG API available at http://localhost:${PORT}/api/`);
        }
        else {
            console.log(`⚠️ Basic endpoints only - some utilities not available`);
        }
    });
    return server;
}
// Start the server immediately
startServer()
    .then((server) => {
    // Keep process alive
    process.on('SIGINT', () => {
        console.log('\n🛑 Shutting down server...');
        server.close(() => {
            process.exit(0);
        });
    });
    // Handle uncaught errors
    process.on('uncaughtException', (err) => {
        console.error('❌ Uncaught Exception:', err);
        process.exit(1);
    });
    process.on('unhandledRejection', (reason, promise) => {
        console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
        process.exit(1);
    });
})
    .catch((error) => {
    console.error('❌ Server startup failed:', error);
    process.exit(1);
});
