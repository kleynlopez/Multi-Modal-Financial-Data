# FinRAG - Multi-Modal Financial Analysis System

TypeScript • React • OpenAI • TailwindCSS • Express

A multi-modal RAG system for analyzing financial documents with AI-powered insights.

## What This Does

FinRAG lets you upload financial documents (PDFs, text files, and audio recordings) and ask questions about them. It uses AI to understand the content and provide answers with source citations.

### Key Features

- **Document Processing**: Handles PDFs, text files, and audio recordings
- **Audio Transcription**: Converts earnings calls and presentations to text using OpenAI Whisper
- **Semantic Search**: Finds relevant information across all your documents
- **AI Analysis**: Uses GPT-4o-mini to generate contextual answers
- **Cost Tracking**: Monitors API usage and implements spending limits
- **Source Citations**: Shows where each answer came from

## Quick Start

### Prerequisites
- Node.js installed
- OpenAI API key

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/finrag-portfolio.git
cd finrag-portfolio

# Install dependencies
npm install

# Set up environment variables
echo "OPENAI_API_KEY=your_key_here" > .env
echo "SESSION_SECRET=your_secret_here" >> .env

# Start the development server
npm run dev
```

The app will be available at `http://localhost:5000`

### Usage

1. Upload a document (PDF, text file, or audio recording)
2. Ask questions like "What were the Q3 2024 results?" or "What did the CEO say about growth?"
3. Get AI-generated answers with confidence scores and source citations
4. Monitor your API usage in the dashboard

## Architecture

### Tech Stack

**Frontend:**
- React + TypeScript
- TailwindCSS for styling
- React Query for data fetching
- Wouter for routing

**Backend:**
- Node.js + Express
- OpenAI API (GPT-4o-mini, text embeddings, Whisper)
- In-memory storage (can be upgraded to a database)

### How It Works

1. **Upload**: Documents are processed to extract text and images
2. **Embedding**: Text is converted to vectors for semantic search
3. **Query**: User questions are vectorized and matched against document chunks
4. **Response**: AI generates answers using relevant context and citations

## Development

### Project Structure

```
├── client/          # React frontend
├── server/          # Express backend
├── shared/          # Shared TypeScript types
└── server/utils/    # Core processing utilities
```

### Key Files

- `server/utils/rag-pipeline.ts` - Main RAG logic
- `server/utils/embeddings.ts` - Vector generation
- `server/utils/pdf-processor.ts` - PDF processing
- `server/utils/audio-processor.ts` - Audio transcription
- `shared/schema.ts` - TypeScript types and validation

### API Endpoints

| Endpoint | Method | Description |
|----------|---------|-------------|
| `/api/upload` | POST | Upload documents |
| `/api/query` | POST | Submit queries |
| `/api/documents` | GET | List documents |
| `/api/metrics` | GET | Usage statistics |

### Building the Project

The project was built in phases:

1. **Data Model** - Define TypeScript types and schemas
2. **Storage** - Implement in-memory data management
3. **Utilities** - Build core processing functions
4. **API** - Create Express endpoints
5. **Frontend** - Build React interface
6. **Integration** - Connect everything together

## Configuration

### Environment Variables

```env
OPENAI_API_KEY=your_openai_api_key
SESSION_SECRET=random_string
```

### Cost Limits

The system includes built-in cost protection:
- Default limit: $1.00 per day
- Rate limiting: 2 concurrent requests
- Token counting: Automatic tracking
- Emergency brake: Auto-shutdown at limits

## Testing

Upload sample documents and try questions like:
- "How is the company performing financially?"
- "What challenges were mentioned in the earnings call?"
- "What were the key metrics for this quarter?"

Expected results:
- AI-generated answers (2-3 paragraphs)
- Confidence scores (usually 70-95%)
- Source citations with similarity scores
- Response time under 5 seconds

## Deployment

### Local Development
```bash
npm run dev
```

### Production Build
```bash
npm run build
npm start
```

The app can be deployed to any platform that supports Node.js applications.

## Troubleshooting

**Common Issues:**

- **API Key Issues**: Verify your OpenAI API key is set correctly
- **Upload Failures**: Check file size limits (25MB max for audio)
- **Low Confidence**: Try more specific questions or upload more relevant documents
- **Processing Errors**: Check server logs for detailed error messages

## Contributing

Feel free to submit issues and pull requests. The codebase is structured to be easily extensible.

## License

MIT License - see LICENSE file for details.