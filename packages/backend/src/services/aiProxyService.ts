import { Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import GeminiClient from './geminiClient';

const ALLOWED_MODELS = ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-pro'];

class AIProxyService {
  validateRequest = [
    body('prompt').isString().isLength({ min: 1, max: 8000 }).withMessage('Prompt is required.'),
    body('model').optional().isString().withMessage('Model must be a string when provided.'),
    body('context').optional().isString().withMessage('Context must be a string when provided.'),
  ];

  async handleRequest(req: Request, res: Response): Promise<void> {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    try {
      const { model, prompt, context } = req.body as { model?: string; prompt: string; context?: string };
      const selectedModel = model && ALLOWED_MODELS.includes(model) ? model : 'gemini-2.5-flash';
      const fullPrompt = context ? `${prompt}\n\nContext:\n${context}` : prompt;

      const result = await GeminiClient.generateContent({
        model: selectedModel,
        contents: fullPrompt,
      });

      res.json({
        model: selectedModel,
        response: result.text ?? '',
      });
    } catch (error) {
      console.error('AI Proxy Error:', error);
      res.status(500).json({ error: 'Failed to process AI request' });
    }
  }
}

export default new AIProxyService();
