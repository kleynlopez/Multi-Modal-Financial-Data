"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Minimal server for debugging - no imports that could fail
require("dotenv/config");
console.log('=== DEBUG SERVER START ===');
console.log('Environment check:');
console.log('- OPENAI_API_KEY:', process.env.OPENAI_API_KEY ? 'SET' : 'NOT SET');
console.log('- JINA_API_KEY:', process.env.JINA_API_KEY ? 'SET' : 'NOT SET');
console.log('- PORT:', process.env.PORT || 5000);
try {
    const express = require('express');
    console.log('✅ Express imported successfully');
    const app = express();
    const PORT = process.env.PORT || 5000;
    app.use(express.json());
    app.get('/health', (req, res) => {
        console.log('Health check called');
        res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });
    app.listen(PORT, () => {
        console.log(`🚀 Debug server running on port ${PORT}`);
        console.log('=== SERVER IS LIVE ===');
    });
    app.on('error', (err) => {
        console.error('❌ Server error:', err);
    });
}
catch (error) {
    console.error('❌ Import/startup error:', error);
    process.exit(1);
}
// Keep process alive
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down...');
    process.exit(0);
});
