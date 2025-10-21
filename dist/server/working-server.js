"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
console.log('Starting server...');
const app = (0, express_1.default)();
const PORT = 5000;
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.get('/health', (req, res) => {
    console.log('Health check hit');
    res.json({ status: 'ok' });
});
app.get('/api/test', (req, res) => {
    console.log('Test endpoint hit');
    res.json({ message: 'Server working!' });
});
app.post('/api/upload', (req, res) => {
    console.log('Upload endpoint hit');
    res.json({ success: true, message: 'Upload works!' });
});
const server = app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
});
server.on('error', (err) => {
    console.error('Server error:', err);
});
