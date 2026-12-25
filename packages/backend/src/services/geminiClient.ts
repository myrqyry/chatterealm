import { GoogleGenAI, type GenerateContentResponse } from '@google/genai';

class GeminiClient {
  private static instance: GoogleGenAI;

  private constructor() {}

  public static getInstance(): GoogleGenAI {
    if (!GeminiClient.instance) {
      if (!process.env.GEMINI_API_KEY) {
        throw new Error('GEMINI_API_KEY is not set');
      }
      GeminiClient.instance = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    }
    return GeminiClient.instance;
  }

  public static async generateContent(params: {
    model: string;
    contents: string | Array<{ role: string; parts: Array<{ text: string }> }>;
    config?: Record<string, unknown>;
  }): Promise<GenerateContentResponse> {
    const client = GeminiClient.getInstance();
    return client.models.generateContent({
      model: params.model,
      contents: params.contents as unknown as string,
      config: params.config,
    });
  }
}

export default GeminiClient;
