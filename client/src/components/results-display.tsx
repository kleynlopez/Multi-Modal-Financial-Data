import React from 'react';
import type { AIResponse } from '@/shared/schema';

interface ResultsDisplayProps {
  response: AIResponse;
}

export function ResultsDisplay({ response }: ResultsDisplayProps) {
  return (
    <div className="bg-white rounded-lg shadow-lg p-6">
      <h2 className="text-xl font-semibold mb-4">Answer</h2>
      <div className="prose max-w-none">
        <p className="text-gray-800 mb-4">{response.answer}</p>
        
        {response.sources && response.sources.length > 0 && (
          <div className="mt-6">
            <h3 className="text-lg font-medium mb-3">Sources</h3>
            <div className="space-y-2">
              {response.sources.map((source, index) => (
                <div key={index} className="text-sm text-gray-600 border-l-2 border-primary pl-3">
                  <div className="font-medium">{source.metadata?.filename}</div>
                  {source.type === 'text' && (
                    <div className="mt-1 line-clamp-2">{source.content}</div>
                  )}
                  {source.type === 'image' && (
                    <div className="mt-1">Page {source.metadata?.pageNumber}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        
        <div className="mt-4 text-xs text-gray-500">
          Confidence: {(response.confidence * 100).toFixed(1)}% | 
          Tokens: {response.tokensUsed}
        </div>
      </div>
    </div>
  );
}
