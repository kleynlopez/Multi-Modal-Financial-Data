import { promises as fs } from 'fs';
import path from 'path';
import OpenAI from 'openai';

/////////////////////////////////////////////////////////
// AUDIO PROCESSING 
// * 1. Transcribe audio to text using OpenAI Whisper
// * 2. Calculate audio duration
// * 3. Split transcript into chunks for embedding
/////////////////////////////////////////////////////////

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });
  
  export interface ProcessedAudio {
    transcript: string;      // Full transcript from Whisper
    textChunks: string[];   // Transcript split into ~500 char chunks
    duration: number;       // Audio duration in seconds
    transcriptionCost: number; // Cost for Whisper API call
  }

// takes audio and transcribes it using openAi Whisper API 
// * 1. Save audio to temporary file (/tmp)
// * 2. Call Whisper API to get transcript
// * 3. Calculate duration and cost
// * 4. Split transcript into 500-character chunks
// * 5. Clean up temporary files

export async function processAudio(buffer: Buffer, filename: string): Promise<ProcessedAudio> {
    // Save buffer to temp file for Whisper API
    const tempDir = '/tmp/audio-processing';
    await fs.mkdir(tempDir, { recursive: true });
    
    // Preserve original file extension (Whisper needs correct extension)
    const ext = path.extname(filename);
    const tempAudioPath = path.join(tempDir, `audio-${Date.now()}${ext}`);
    await fs.writeFile(tempAudioPath, buffer);
  
    try {
      // Call OpenAI Whisper API to transcribe audio
      console.log(`[Audio] Transcribing ${filename} using Whisper API...`);
      const startTime = Date.now();
      
      const transcription = await openai.audio.transcriptions.create({
        file: await fs.readFile(tempAudioPath) as any,
        model: 'whisper-1',
        response_format: 'verbose_json', // Get duration info
      });
  
      const endTime = Date.now();
      const processingTime = (endTime - startTime) / 1000;
      
      console.log(`[Audio] Transcription complete in ${processingTime.toFixed(2)}s`);
  
      // Extract transcript and duration
      const transcript = transcription.text;
      const duration = (transcription as any).duration || estimateDuration(buffer.length);
      
      // Calculate cost: $0.006 per minute
      const durationMinutes = duration / 60;
      const transcriptionCost = durationMinutes * 0.006;
  
      console.log(`[Audio] Duration: ${duration.toFixed(2)}s (${durationMinutes.toFixed(2)} min)`);
      console.log(`[Audio] Cost: $${transcriptionCost.toFixed(4)}`);
  
      // Split transcript into chunks of ~500 characters (for better retrieval)
      const chunkSize = 500;
      const textChunks: string[] = [];
      for (let i = 0; i < transcript.length; i += chunkSize) {
        const chunk = transcript.slice(i, i + chunkSize).trim();
        if (chunk.length > 0) {
          textChunks.push(chunk);
        }
      }
  
      console.log(`[Audio] Created ${textChunks.length} text chunks from transcript`);
  
      return {
        transcript,
        textChunks,
        duration,
        transcriptionCost,
      };
  
    } finally {
      // Clean up temporary file
      try {
        await fs.unlink(tempAudioPath);
      } catch (error) {
        console.error('[Audio] Failed to delete temp file:', error);
      }
    }
  }

// Estimate audio duration based on file size 
function estimateDuration(fileSizeBytes: number): number {
    const bitrateKbps = 128; // Average for MP3
    const fileSizeKb = fileSizeBytes / 1024;
    const durationSeconds = (fileSizeKb * 8) / bitrateKbps;
    return durationSeconds;
  }

// validate audio file 
//SUPPORTED FORMATS:.mp3, .mp4, .mpeg, .mpga, .m4a, .wav, .webm
export function isAudioFile(filename: string): boolean {
    const supportedExtensions = ['.mp3', '.mp4', '.mpeg', '.mpga', '.m4a', '.wav', '.webm'];
    const ext = path.extname(filename).toLowerCase();
    return supportedExtensions.includes(ext);
  }

// get audio type 
export function getAudioMimeType(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.mp3': 'audio/mpeg',
      '.mp4': 'audio/mp4',
      '.mpeg': 'audio/mpeg',
      '.mpga': 'audio/mpeg',
      '.m4a': 'audio/mp4',
      '.wav': 'audio/wav',
      '.webm': 'audio/webm',
    };
    return mimeTypes[ext] || 'audio/mpeg';
  }


