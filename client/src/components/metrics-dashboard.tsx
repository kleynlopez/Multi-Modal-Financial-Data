import React from 'react';
import type { UsageMetrics } from '@/shared/schema';

interface MetricsDashboardProps {
  metrics: UsageMetrics;
}

export function MetricsDashboard({ metrics }: MetricsDashboardProps) {
  return (
    <div className="bg-white rounded-lg shadow-lg p-6">
      <h2 className="text-xl font-semibold mb-4">Usage Dashboard</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-blue-50 p-4 rounded-lg">
          <div className="text-2xl font-bold text-blue-600">{metrics.totalQueries}</div>
          <div className="text-sm text-gray-600">Total Queries</div>
        </div>
        
        <div className="bg-green-50 p-4 rounded-lg">
          <div className="text-2xl font-bold text-green-600">{metrics.totalTokens.toLocaleString()}</div>
          <div className="text-sm text-gray-600">Total Tokens</div>
        </div>
        
        <div className="bg-purple-50 p-4 rounded-lg">
          <div className="text-2xl font-bold text-purple-600">${metrics.estimatedCost.toFixed(3)}</div>
          <div className="text-sm text-gray-600">Total Cost</div>
        </div>
        
        <div className="bg-orange-50 p-4 rounded-lg">
          <div className="text-2xl font-bold text-orange-600">
            {metrics.averageResponseTime ? `${metrics.averageResponseTime}ms` : 'N/A'}
          </div>
          <div className="text-sm text-gray-600">Avg Response Time</div>
        </div>
      </div>
      
      {metrics.todayQueries > 0 && (
        <div className="mt-4 p-4 bg-gray-50 rounded-lg">
          <h3 className="font-medium mb-2">Today's Usage</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>Queries: {metrics.todayQueries}</div>
            <div>Tokens: {metrics.todayTokens}</div>
            {metrics.todayWhisperMinutes && <div>Audio: {metrics.todayWhisperMinutes.toFixed(1)}min</div>}
            {metrics.todayImageCount && <div>Images: {metrics.todayImageCount}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
