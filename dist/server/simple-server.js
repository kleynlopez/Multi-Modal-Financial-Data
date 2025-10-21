"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const http_1 = require("http");
// Load environment variables
require("dotenv/config");
console.log('🚀 Starting simple server...');
console.log('Environment check:', {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY ? 'SET' : 'NOT SET',
    JINA_API_KEY: process.env.JINA_API_KEY ? 'SET' : 'NOT SET',
    PORT: process.env.PORT || 5000
});
async function startServer() {
    const app = (0, express_1.default)();
    const PORT = process.env.PORT || 5000;
    // Middleware
    app.use((0, cors_1.default)());
    app.use(express_1.default.json());
    app.use(express_1.default.urlencoded({ extended: true }));
    // Test route
    app.get('/health', (_, res) => {
        res.json({
            status: 'ok',
            timestamp: new Date().toISOString(),
            environment: process.env.NODE_ENV || 'development'
        });
    });
    // Upload endpoint
    app.post('/api/upload', (_, res) => {
        res.json({ success: true, message: 'Upload endpoint working!' });
    });
    app.get('/api/test', (_, res) => {
        res.json({ message: 'Test endpoint working!', timestamp: new Date().toISOString() });
    });
    // Create HTTP server
    const httpServer = (0, http_1.createServer)(app);
    return new Promise((resolve, reject) => {
        httpServer.listen(PORT, () => {
            console.log(`✅ Simple server running on port ${PORT}`);
            console.log(`🔗 Health: http://localhost:${PORT}/health`);
            console.log(`🔗 Test: http://localhost:${PORT}/api/test`);
            resolve(app);
        });
        httpServer.on('error', (err) => {
            console.error('❌ Server error:', err);
            reject(err);
        });
    });
}
// Start the server
console.log('🚀 Starting simple server...');
startServer()
    .then(() => {
    console.log('✅ Simple server setup completed');
})
    .catch((error) => {
    console.error('❌ Simple server failed:', error);
    process.exit(1);
});
