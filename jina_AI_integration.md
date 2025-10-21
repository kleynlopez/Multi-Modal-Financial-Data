# Jina AI CLIP Integration - Complete File Changes

## Quick Summary
10 files were modified to add Jina AI CLIP embeddings for multimodal RAG.

---

## BACKEND FILES (6 files)

### 1. `server/utils/embeddings.ts`
**What changed:** Added `generateImageEmbedding()` function for Jina CLIP

**Key additions:**
- New function: `generateImageEmbedding(imageDataOrText: string)` 
- Uses Jina AI API: `https://api.jina.ai/v1/embeddings`
- Model: `jina-clip-v1`
- Returns 768-dimensional vectors
- Accepts base64 data URIs or text

**Code to add:**
```typescript
// Add after generateTextEmbedding() function

export async function generateImageEmbedding(imageDataOrText: string): Promise<EmbeddingResult> {
  const response = await fetch("https://api.jina.ai/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${process.env.JINA_API_KEY}`,
    },
    body: JSON.stringify({
      model: "jina-clip-v1",
      input: [{ image: imageDataOrText }],
    }),
  });

  if (!response.ok) {
    throw new Error(`Jina API error: ${response.statusText}`);
  }

  const data = await response.json();
  
  return {
    embedding: data.data[0].embedding,
    tokensUsed: 0,
    provider: "jina",
    model: "jina-clip-v1",
    dimension: 768,
  };
}
```

---

### 2. `server/utils/rag-pipeline.ts`
**What changed:** Complete rewrite for dual-embedding retrieval

**Major changes:**
- Generates both OpenAI text AND Jina CLIP embeddings for queries
- Searches both text chunks and image embeddings
- Score fusion: 70% text + 30% image (normalized)
- Returns top 12 results (max 10 text, 3 images)
- Minimum 3 text chunks enforced

**Key sections:**
```typescript
// 1. Generate dual embeddings
const [textEmbedResult, imageEmbedResult] = await Promise.all([
  generateTextEmbedding(query),
  generateImageEmbedding(query),
]);

// 2. Parallel retrieval
const textResults = storage.getAllTextChunks().map(chunk => ({
  score: cosineSimilarity(textEmbedResult.embedding, chunk.embedding),
  // ... chunk data
}));

const imageResults = storage.getAllImageEmbeddings().map(img => ({
  score: cosineSimilarity(imageEmbedResult.embedding, img.embedding),
  // ... image data
}));

// 3. Score normalization
const maxTextScore = Math.max(...textResults.map(r => r.score), 0.01);
const maxImageScore = Math.max(...imageResults.map(r => r.score), 0.01);

// 4. Weighted fusion
const allCandidates = [
  ...textResults.map(r => ({ ...r, fusedScore: 0.7 * (r.score / maxTextScore) })),
  ...imageResults.map(r => ({ ...r, fusedScore: 0.3 * (r.score / maxImageScore) }))
];

// 5. Sort and select top results
allCandidates.sort((a, b) => b.fusedScore - a.fusedScore);
```

---

### 3. `server/utils/pdf-processor.ts`
**What changed:** Use Jina CLIP instead of OpenAI for image embeddings

**Find this section (around line 180):**
```typescript
// OLD CODE (remove this):
const imageEmbedResult = await generateTextEmbedding(imageDataUri);

// NEW CODE (use this):
const imageEmbedResult = await generateImageEmbedding(imageDataUri);
```

**Update import:**
```typescript
import { generateTextEmbedding, generateImageEmbedding } from "./embeddings.js";
```

---

### 4. `shared/schema.ts`
**What changed:** Added image-related fields

**Add to Document type:**
```typescript
export interface Document {
  // ... existing fields ...
  imageCount: number;  // NEW - how many images in this document
}
```

**Add to UsageMetrics type:**
```typescript
export interface UsageMetrics {
  // ... existing fields ...
  todayImageCount: number;  // NEW - images processed today
}
```

**Update insertDocumentSchema:**
```typescript
export const insertDocumentSchema = createInsertSchema(documents).extend({
  imageCount: z.number().default(0),  // NEW
});
```

---

### 5. `server/utils/rate-limiter.ts`
**What changed:** Added Jina cost tracking and limits

**Add constants (top of file):**
```typescript
const JINA_IMAGE_COST = 0.02 / 1000;  // NEW - ~$0.02 per 1K images
const MAX_IMAGES_PER_DAY = 10000;     // NEW - daily image limit
const DAILY_COST_LIMIT = 1.50;        // CHANGED from 1.00
```

**Update checkCostLimits():**
```typescript
export function checkCostLimits(): void {
  const metrics = getUsageMetrics();
  
  // Existing checks...
  
  // NEW - Image limit check
  if (metrics.todayImageCount >= MAX_IMAGES_PER_DAY) {
    throw new Error(`Daily image limit (${MAX_IMAGES_PER_DAY}) exceeded`);
  }
  
  // Update cost calculation to include images
  const imageCost = metrics.todayImageCount * JINA_IMAGE_COST;
  const totalCost = tokenCost + whisperCost + imageCost;
  
  if (totalCost >= DAILY_COST_LIMIT) {
    throw new Error(`Daily cost limit ($${DAILY_COST_LIMIT}) exceeded`);
  }
}
```

**Update trackAPIUsage():**
```typescript
export function trackAPIUsage(
  tokens: number = 0, 
  whisperMinutes: number = 0,
  images: number = 0  // NEW parameter
): void {
  // ... existing code ...
  usageMetrics.todayImageCount += images;  // NEW
  usageMetrics.estimatedCost += images * JINA_IMAGE_COST;  // NEW
}
```

---

### 6. `server/storage.ts`
**What changed:** Added image embedding storage

**Add to storage class:**
```typescript
private imageEmbeddings = new Map<string, ImageEmbedding[]>();

storeImageEmbeddings(embeddings: ImageEmbedding[]): void {
  for (const emb of embeddings) {
    const key = emb.documentId;
    const existing = this.imageEmbeddings.get(key) || [];
    this.imageEmbeddings.set(key, [...existing, emb]);
  }
}

getAllImageEmbeddings(): ImageEmbedding[] {
  return Array.from(this.imageEmbeddings.values()).flat();
}
```

**Update IStorage interface:**
```typescript
export interface IStorage {
  // ... existing methods ...
  storeImageEmbeddings(embeddings: ImageEmbedding[]): void;
  getAllImageEmbeddings(): ImageEmbedding[];
}
```

---

## FRONTEND FILES (2 files)

### 7. `client/src/components/results-display.tsx`
**What changed:** Display image sources

**Add image sources section (after text sources):**
```tsx
{/* Image Sources */}
{imageSources && imageSources.length > 0 && (
  <div className="mt-4">
    <h4 className="font-medium mb-2">Image Sources:</h4>
    <div className="grid grid-cols-2 gap-2">
      {imageSources.map((img, idx) => (
        <div key={idx} className="border rounded p-2">
          <div className="text-xs text-muted-foreground">
            Page {img.pageNumber} (Score: {(img.similarity * 100).toFixed(0)}%)
          </div>
        </div>
      ))}
    </div>
  </div>
)}
```

---

### 8. `client/src/components/query-interface.tsx`
**What changed:** Fix metrics refresh (bug fix, not Jina-specific)

**Add import:**
```typescript
import { useQueryClient } from "@tanstack/react-query";
```

**Add inside component:**
```typescript
const queryClient = useQueryClient();
```

**Update mutation onSuccess:**
```typescript
onSuccess: (data: QueryResponse) => {
  if (data.success && data.response) {
    onQueryComplete(data.response);
    setQuery("");
    
    // NEW - Refresh metrics
    queryClient.invalidateQueries({ queryKey: ['/api/metrics'] });
  }
}
```

---

## ENVIRONMENT VARIABLES

Add to your `.env` file:
```bash
JINA_API_KEY=your-jina-api-key-here
```

Get your key from: https://jina.ai/embeddings

---

## ROUTE UPDATES

### `server/routes.ts`
**What changed:** Store image embeddings during PDF processing

**Find PDF processing section and update:**
```typescript
// After generating image embeddings in PDF processor
const imageEmbeddings = /* result from PDF processor */;

// Store them
storage.storeImageEmbeddings(imageEmbeddings);

// Update document record
const doc = {
  // ... existing fields ...
  imageCount: imageEmbeddings.length,  // NEW
};

// Track usage
trackAPIUsage(totalTokens, 0, imageEmbeddings.length);  // NEW 3rd param
```

---

## KEY CONCEPTS

### Score Fusion Algorithm:
1. **Normalize** each modality's scores by dividing by max score in that category
2. **Weight** text results at 70%, image results at 30%
3. **Combine** into single `fusedScore`
4. **Sort** all candidates by fusedScore
5. **Select** top 12 (with max 10 text, 3 images)
6. **Backfill** with text-only results if needed to ensure minimum 3 text chunks

### Cost Structure:
- **OpenAI text embeddings**: $0.00002 / 1K tokens
- **Jina CLIP images**: $0.02 / 1K images  
- **Daily limits**: $1.50 total, 100K tokens, 10K images, 60 min audio

---

## TESTING CHECKLIST

After implementing all changes:

1. ✅ Upload a PDF document
2. ✅ Verify both text chunks AND image embeddings are stored
3. ✅ Submit a query
4. ✅ Verify dual embeddings are generated (OpenAI + Jina)
5. ✅ Check that results include both text sources and image sources
6. ✅ Verify metrics update (token count, image count, cost)
7. ✅ Confirm confidence scores are displayed

---

## FILES SUMMARY

**Backend (Core):**
1. `server/utils/embeddings.ts` - Jina CLIP function
2. `server/utils/rag-pipeline.ts` - Dual retrieval + fusion
3. `server/utils/pdf-processor.ts` - Use CLIP for images
4. `server/utils/rate-limiter.ts` - Image cost tracking
5. `server/storage.ts` - Image embedding storage
6. `server/routes.ts` - Updated processing flow

**Schema:**
7. `shared/schema.ts` - Image fields

**Frontend:**
8. `client/src/components/results-display.tsx` - Show images
9. `client/src/components/query-interface.tsx` - Metrics fix

**Docs:**
10. `replit.md` - Architecture documentation

---

**Total: 10 files modified**
