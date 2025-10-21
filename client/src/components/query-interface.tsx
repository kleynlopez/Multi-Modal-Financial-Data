import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { AIResponse } from '@/shared/schema';

interface QueryInterfaceProps {
  onQueryComplete: (response: AIResponse) => void;
}

export function QueryInterface({ onQueryComplete }: QueryInterfaceProps) {
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setIsLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim() }),
      });
      
      const result = await response.json();
      
      if (result.success && result.response) {
        // The backend returns result.response which contains the AIResponse
        onQueryComplete(result.response);
        setQuery(''); // Clear the input on success
      } else {
        const errorMessage = result.message || result.error || 'Query failed';
        setError(errorMessage);
        console.error('Query failed:', errorMessage);
      }
    } catch (error) {
      const errorMessage = 'Network error - please check if the backend is running';
      setError(errorMessage);
      console.error('Query failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-lg p-6">
      <h2 className="text-xl font-semibold mb-4">Ask Questions</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <textarea
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask a question about your documents..."
            className="w-full border border-gray-300 rounded-md px-3 py-2 min-h-[100px] resize-none"
            disabled={isLoading}
          />
        </div>
        
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-md p-3">
            <p className="text-red-600 text-sm">{error}</p>
          </div>
        )}
        
        <Button type="submit" disabled={isLoading || !query.trim()}>
          {isLoading ? 'Thinking...' : 'Ask Question'}
        </Button>
      </form>
    </div>
  );
}
