// Like the main show room for the user with our entire 
// app functionality organized and displayed 

import { useState } from "react";
import { useQuery } from '@tanstack/react-query';
import { QueryInterface } from '@/components/query-interface';
import { ResultsDisplay } from '@/components/results-display';
import { MetricsDashboard } from '@/components/metrics-dashboard';
import type { AIResponse, UsageMetrics, Document } from '@/shared/schema';

export default function Home() {
  const [showUpload, setShowUpload] = useState(false);
  const [queryResponse, setQueryResponse] = useState<AIResponse | null>(null);

  // Fetch metrics using React Query
  const { data: metricsRaw, error: metricsError, isLoading: metricsLoading } = useQuery<Record<string, any>>({
    queryKey: ['/api/metrics'],
    refetchInterval: 5000, // Refresh every 5 seconds
  });

  // Transform metrics data to match schema (handle both full and fallback responses)
  const metrics: UsageMetrics | null = metricsRaw ? {
    totalQueries: metricsRaw.totalQueries || metricsRaw.totalRequests || 0,
    totalTokens: metricsRaw.totalTokens || 0,
    estimatedCost: metricsRaw.estimatedCost || 0,
    averageResponseTime: metricsRaw.averageResponseTime || 0,
    averageConfidence: metricsRaw.averageConfidence || 0,
    todayQueries: metricsRaw.todayQueries || 0,
    todayTokens: metricsRaw.todayTokens || 0,
    todayWhisperMinutes: metricsRaw.todayWhisperMinutes || metricsRaw.whisperMinutes || 0,
    todayWhisperCost: metricsRaw.todayWhisperCost || metricsRaw.whisperCost || 0,
    todayImageCount: metricsRaw.todayImageCount || metricsRaw.imageCount || 0,
  } : null;

  // Fetch documents using React Query
  const { data: documents, error: documentsError, isLoading: documentsLoading } = useQuery<Document[]>({
    queryKey: ['/api/documents'],
    refetchInterval: 10000, // Refresh every 10 seconds
  });

  const handleQueryComplete = (response: AIResponse) => {
    setQueryResponse(response);
  };

  return (
    <div className="bg-gray-50 min-h-screen">
      <main className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto space-y-8">
          {/* Header Section */}
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold text-green-600 mb-4">
              Welcome to FinRAG
            </h1>
            <p className="text-lg text-gray-600">
              Multi-Modal Financial Analysis powered by AI
            </p>
          </div>

          {/* Metrics Dashboard */}
          {metricsLoading && (
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Usage Dashboard</h2>
              <div className="flex items-center justify-center py-8">
                <div className="text-gray-500">Loading metrics...</div>
              </div>
            </div>
          )}
          
          {metricsError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-6">
              <h2 className="text-xl font-semibold mb-4 text-red-800">Connection Error</h2>
              <p className="text-red-600">Unable to load metrics. Backend may be starting up or experiencing issues.</p>
            </div>
          )}
          
          {metrics && !metricsLoading && (
            <MetricsDashboard metrics={metrics} />
          )}

          {/* Main Content Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Query Interface */}
            <div>
              <QueryInterface onQueryComplete={handleQueryComplete} />
            </div>

            {/* Results Display or Upload CTA */}
            <div>
              {queryResponse ? (
                <ResultsDisplay response={queryResponse} />
              ) : (
                <div className="bg-white rounded-lg shadow-lg p-6">
                  <h2 className="text-xl font-semibold mb-4">Upload Documents</h2>
                  <p className="text-gray-600 mb-6">
                    Upload PDF, TXT, or audio files to start asking questions and get AI-powered insights.
                  </p>
                  
                  <div className="space-y-4">
                    <button 
                      onClick={() => setShowUpload(true)}
                      className="w-full bg-green-600 text-white px-6 py-3 rounded-md font-medium hover:bg-green-700 transition-colors"
                    >
                      Upload Document
                    </button>
                    
                    {/* Documents status */}
                    {documentsLoading && (
                      <div className="text-sm text-gray-500">
                        Loading documents...
                      </div>
                    )}
                    
                    {documentsError && (
                      <div className="text-sm text-red-600">
                        Error loading documents
                      </div>
                    )}
                    
                    {documents && documents.length > 0 && (
                      <div className="text-sm text-gray-600">
                        <p className="font-medium mb-2">{documents.length} documents uploaded</p>
                        <div className="text-xs">
                          {documents.slice(0, 3).map((doc: Document, index: number) => (
                            <div key={index} className="truncate">• {doc.filename}</div>
                          ))}
                          {documents.length > 3 && <div>• ... and {documents.length - 3} more</div>}
                        </div>
                      </div>
                    )}
                    
                    {documents && documents.length === 0 && !documentsLoading && (
                      <div className="text-sm text-gray-500">
                        No documents uploaded yet
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Upload modal placeholder */}
      {showUpload && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4">Upload Document</h3>
            <p className="text-gray-600 mb-4">Upload functionality will be implemented here.</p>
            <button 
              onClick={() => setShowUpload(false)}
              className="bg-green-600 text-white px-4 py-2 rounded-md"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
