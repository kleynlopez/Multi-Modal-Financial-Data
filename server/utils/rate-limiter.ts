/////////////////////////////////////////////////////////
// Prevents excessive spending on Open AI API 
//* 1. Queue System: Only allows 2 API requests at the same time (prevents overload)
//* 2. Daily Tracker: Counts how many tokens (words) we've used today
//* 3. Cost Calculator: Estimates how much money we've spent
//* 4. Emergency Brake: Stops everything if we hit our daily limit
/////////////////////////////////////////////////////////

import PQueue from 'p-queue';

// Create Queue, 2 at a time
export const apiQueue = new PQueue({
    concurrency: 2, // Process max 2 requests at the same time
    interval: 1000, // Check every 1 second
    intervalCap: 3, // Max 3 requests per second
  });

// Cost constants for Jina AI integration
const JINA_IMAGE_COST = 0.02 / 1000;  // ~$0.02 per 1K images
const MAX_IMAGES_PER_DAY = 10000;     // daily image limit
const DAILY_COST_LIMIT = 1.50;        // Updated to $1.50 to include Jina costs

// Track API usage
export interface UsageTracker {
    requestCount: number;      // How many times we called APIs today
    tokenCount: number;         // How many "words" we sent to OpenAI (tokens = chunks of text)
    estimatedCost: number;      // Rough estimate of money spent in dollars
    whisperMinutes: number;     // Audio minutes transcribed with Whisper today
    whisperCost: number;        // Cost for Whisper API transcriptions today
    imageCount: number;         // Images processed with Jina today (NEW)
    lastReset: Date;            // When we last reset the counter (midnight)
  }

  const dailyUsage: UsageTracker = {
    requestCount: 0,
    tokenCount: 0,
    estimatedCost: 0,
    whisperMinutes: 0,
    whisperCost: 0,
    imageCount: 0,         // NEW field for Jina image tracking
    lastReset: new Date(),
  };

// Reset usage if new day 
function resetIfNewDay(): void {
    const now = new Date();
    if (now.toDateString() !== dailyUsage.lastReset.toDateString()) {
      dailyUsage.requestCount = 0;
      dailyUsage.tokenCount = 0;
      dailyUsage.estimatedCost = 0;
      dailyUsage.whisperMinutes = 0;
      dailyUsage.whisperCost = 0;
      dailyUsage.imageCount = 0;      // NEW: Reset image count daily
      dailyUsage.lastReset = now;
    }
  }

// Track API usage - updated to support images
export function trackAPIUsage(tokens: number, images: number = 0): void {
    resetIfNewDay();
  
    // Add this request to our daily totals
    dailyUsage.requestCount++;
    dailyUsage.tokenCount += tokens;
    dailyUsage.imageCount += images;
    
    // Cost calculation: OpenAI tokens + Jina images
    const tokenCost = (tokens / 1000) * 0.005;  // OpenAI pricing
    const imageCost = images * JINA_IMAGE_COST;  // Jina pricing
    dailyUsage.estimatedCost += tokenCost + imageCost;
  }

// Track whisper API usage (Audio transcription)
export function trackWhisperUsage(durationSeconds: number, cost: number): void {
    resetIfNewDay();
  
    // Add to Whisper totals
    const durationMinutes = durationSeconds / 60;
    dailyUsage.whisperMinutes += durationMinutes;
    dailyUsage.whisperCost += cost;
    dailyUsage.estimatedCost += cost; // Add to total cost
  }

// Track Jina image processing (NEW for multimodal RAG)
export function trackImageUsage(imageCount: number): void {
    resetIfNewDay();
    
    // Add to image totals
    dailyUsage.imageCount += imageCount;
    const imageCost = imageCount * JINA_IMAGE_COST;
    dailyUsage.estimatedCost += imageCost;
}

// Track Jina image embedding usage (alias for consistency with routes)
export function trackImageEmbeddingUsage(imageCount: number, tokensUsed: number = 0): void {
    resetIfNewDay();
    
    // Add to image totals
    dailyUsage.imageCount += imageCount;
    const imageCost = imageCount * JINA_IMAGE_COST;
    dailyUsage.estimatedCost += imageCost;
    
    // Also track any additional tokens used
    if (tokensUsed > 0) {
        dailyUsage.tokenCount += tokensUsed;
        const tokenCost = (tokensUsed / 1000) * 0.005;
        dailyUsage.estimatedCost += tokenCost;
    }
}

// get daily stats 
export function getDailyUsage(): UsageTracker {
    return { ...dailyUsage };
  }

// Emergency brake: Check if we are under budget, if limit 
//it stops everything 
export function checkCostLimits(): void {
    const MAX_DAILY_TOKENS = 100000; // 100K tokens = roughly 75,000 words
    const MAX_WHISPER_MINUTES = 60; // Max 60 minutes of audio per day (= $0.36)
  
    if (dailyUsage.tokenCount > MAX_DAILY_TOKENS) {
      throw new Error(`Daily token limit exceeded (${MAX_DAILY_TOKENS} tokens)`);
    }
  
    if (dailyUsage.whisperMinutes > MAX_WHISPER_MINUTES) {
      throw new Error(`Daily Whisper limit exceeded (${MAX_WHISPER_MINUTES} minutes)`);
    }

    // NEW: Image limit check for Jina
    if (dailyUsage.imageCount >= MAX_IMAGES_PER_DAY) {
      throw new Error(`Daily image limit (${MAX_IMAGES_PER_DAY}) exceeded`);
    }
  
    // Updated cost limit to include Jina image costs
    if (dailyUsage.estimatedCost > DAILY_COST_LIMIT) {
      throw new Error(`Daily cost limit exceeded ($${DAILY_COST_LIMIT})`);
    }
  }