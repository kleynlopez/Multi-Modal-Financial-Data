// This is the main code that renders entire application to user 
// * 1- Sets up React Query - Manages API calls and data fetching
// * 2-Creates the layout - Header with title, main content area
// * 3- Imports HomePage - The main page component 
// * 4-Uses TailwindCSS - For styling (bg-primary, text-white, etc.)

import React, { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Router, Route } from 'wouter';
import { queryClient } from './lib/queryClient';
import Home from "./pages/home";
import NotFound from "./pages/not-found";

// Upload Modal Component
function UploadModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setSelectedFile(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    
    setIsUploading(true);
    
    try {
      // Try to upload to backend, fallback to mock if it fails
      const formData = new FormData();
      formData.append('file', selectedFile);
      
      const response = await fetch('http://localhost:5000/api/upload', {
        method: 'POST',
        body: formData,
      });
      
      if (response.ok) {
        const result = await response.json();
        alert(`✅ Upload successful: ${result.message || 'File uploaded!'}`);
      } else {
        throw new Error('Upload failed');
      }
    } catch (error) {
      // Mock upload if backend is not available
      setTimeout(() => {
        alert(`📁 File "${selectedFile.name}" selected! (Backend offline - this is a demo)`);
      }, 500);
    } finally {
      setIsUploading(false);
      setSelectedFile(null);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold">Upload Document</h3>
          <button 
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
          >
            ✕
          </button>
        </div>
        
        <div className="space-y-4">
          <p className="text-gray-600 text-sm">
            Upload PDF, TXT, or audio files for AI analysis.
          </p>
          
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
            <input
              type="file"
              id="file-upload"
              accept=".pdf,.txt,.mp3,.wav,.m4a"
              onChange={handleFileSelect}
              className="hidden"
            />
            <label 
              htmlFor="file-upload"
              className="cursor-pointer block"
            >
              <div className="text-gray-500 mb-2">📄</div>
              <div className="text-sm text-gray-600">
                {selectedFile ? selectedFile.name : "Click or drag to select file"}
              </div>
              <div className="text-xs text-gray-400 mt-1">
                PDF, TXT, MP3, WAV, M4A supported
              </div>
            </label>
          </div>
          
          {selectedFile && (
            <div className="bg-blue-50 p-3 rounded text-sm">
              <strong>Selected:</strong> {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
            </div>
          )}
          
          <div className="flex gap-3 pt-4">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              onClick={handleUpload}
              disabled={!selectedFile || isUploading}
              className="flex-1 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isUploading ? 'Uploading...' : 'Upload'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Simple header with both TailwindCSS and inline styles for visibility
function SimpleHeader({ onUploadClick }: { onUploadClick: () => void }) {
  return (
    <header 
      className="bg-green-600 text-white p-4"
      style={{ 
        backgroundColor: '#059669', 
        color: 'white', 
        padding: '16px' 
      }}
    >
      <div className="container mx-auto flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold" style={{ fontSize: '20px', fontWeight: 'bold' }}>
            FinRAG
          </h1>
          <p className="text-sm opacity-90" style={{ fontSize: '14px', opacity: 0.9 }}>
            Multi-Modal Financial Analysis
          </p>
        </div>
        <button 
          onClick={onUploadClick}
          className="bg-white/20 hover:bg-white/30 px-4 py-2 rounded-md text-sm font-medium transition-colors"
          style={{ 
            backgroundColor: 'rgba(255,255,255,0.2)', 
            padding: '8px 16px', 
            borderRadius: '6px',
            fontSize: '14px',
            fontWeight: '500'
          }}
        >
          Upload Document
        </button>
      </div>
    </header>
  );
}

function App() {
  const [showUploadModal, setShowUploadModal] = useState(false);

  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <div className="min-h-screen bg-gray-100">
          <SimpleHeader onUploadClick={() => setShowUploadModal(true)} />
          
          <Route path="/" component={() => <Home />} />
          <Route component={() => <NotFound />} />
          
          <UploadModal 
            isOpen={showUploadModal} 
            onClose={() => setShowUploadModal(false)} 
          />
        </div>
      </Router>
    </QueryClientProvider>
  );
}

export default App;