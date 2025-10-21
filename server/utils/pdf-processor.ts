import { promises as fs } from 'fs';
import path from 'path';
import { fromBuffer } from 'pdf2pic';

//////
// PDF and text processing 
// Extract text from pdf, convert pdf to images, 
// split text into chunks for embedding 
// Note* The prototype only converts first 10 pages, remove for launch (line 70-84)
////////////////////////////////////////////

export interface ProcessedPDF {
    text: string;         // Full text extracted from document
    textChunks: string[]; // Text split into ~500 char chunks
    pageCount: number;    // Number of pages (0 for text files)
    images: Buffer[];     // PDF pages converted to images
  }

//Process PDF 
// * 1. Save PDF to temporary file (/tmp)
// * 2. Use pdf-parse to extract all text
// * 3. Split text into 500-character chunks
// * 4. Use pdf2pic to convert pages to PNG images
// * 5. Clean up temporary files
// 

 // Save buffer to temp file for pdf2pic
export async function processPDF(buffer: Buffer): Promise<ProcessedPDF> {
    const tempDir = '/tmp/pdf-processing';
    await fs.mkdir(tempDir, { recursive: true });
    const tempPdfPath = path.join(tempDir, `input-${Date.now()}.pdf`);
    await fs.writeFile(tempPdfPath, buffer);

// import PDF parser for text extraction
const pdfParseModule = await import("pdf-parse");
const pdfParse = (pdfParseModule as any).default || pdfParseModule;
const parseFn = typeof pdfParse === 'function' ? pdfParse : (pdfParse as any).PDFParse || pdfParse;

//Extract text from PDF 
const data = await parseFn(buffer);
const text = data.text;

// Split text into chunks of 500 characters, better for retrieval 
const chunkSize = 500;
const textChunks: string[] = [];
for (let i = 0; i < text.length; i += chunkSize) {
  const chunk = text.slice(i, i + chunkSize).trim();
  if (chunk.length > 0) {
    textChunks.push(chunk);
  }
}

// Convert PDF to images 
const images: Buffer[] = [];
const pageCount = data.numpages;

//Convert PDF to images using pdf2pic
try {
    const options = {
      density: 100,        // Image quality (DPI)
      saveFilename: `page`,
      savePath: tempDir,
      format: "png",
      width: 800,
      height: 1000
    };

    const converter = fromBuffer(buffer, options);
    
// Convert first 10 pages to images (limit for MVP)
const maxPages = Math.min(pageCount, 10);
for (let i = 1; i <= maxPages; i++) {
  try {
    const result = await converter(i);
    if (result && result.path) {
      const imageBuffer = await fs.readFile(result.path);
      images.push(imageBuffer);
      // Cleanup individual image file
      await fs.unlink(result.path);
    }
  } catch (pageError) {
    console.error(`Error converting page ${i}:`, pageError);
  }
}

//clean up temporary PDF file 
await fs.rm(tempPdfPath);
} catch (error) {
  console.error('Error converting PDF to images:', error);
  // Cleanup on error
  try {
    await fs.rm(tempPdfPath);
  } catch {}
}

return {
    text,
    textChunks,
    pageCount,
    images,
  };
}

// Process text file (transcript) 
// Takes plain text file and splits into chunks for embedding 
export async function processTranscript(text: string): Promise<ProcessedPDF> {
    // Split text into chunks of ~500 characters
    const chunkSize = 500;
    const textChunks: string[] = [];
    for (let i = 0; i < text.length; i += chunkSize) {
      const chunk = text.slice(i, i + chunkSize).trim();
      if (chunk.length > 0) {
        textChunks.push(chunk);
      }
    }
  
    return {
      text,
      textChunks,
      pageCount: 0,   // No pages in text files
      images: [],     // No images in text files
    };
  }
