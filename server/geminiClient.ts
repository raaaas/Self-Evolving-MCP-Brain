import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';

export const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-helium';
export const AVAILABLE_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'] as const;

export class GeminiAPIError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = 'GeminiAPIError';
    this.status = status;
  }
}

export interface ChatResult {
  content: string;
  model: string;
  routed_via: string;
}

export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ContentBlock[];
}

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

export function isKeyConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiAPIError(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
      503,
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

function resolveModel(requested?: string): string {
  if (!requested) return DEFAULT_MODEL;
  const trimmed = requested.trim();
  if (!trimmed || trimmed === 'auto') return DEFAULT_MODEL;
  return trimmed;
}

function parseDataUrl(url: string): { mime_type: string; data: string } | null {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(url);
  if (!match) return null;
  return { mime_type: match[1], data: match[2] };
}

function toInteractionContentParts(
  content: string | ContentBlock[],
): Array<Record<string, unknown>> {
  if (typeof content === 'string') {
    return [{ type: 'text', text: content }];
  }
  const parts: Array<Record<string, unknown>> = [];
  for (const block of content) {
    if (block.type === 'text') {
      parts.push({ type: 'text', text: block.text });
    } else if (block.type === 'image_url') {
      const parsed = parseDataUrl(block.image_url.url);
      if (parsed) {
        parts.push({
          type: 'image',
          mime_type: parsed.mime_type,
          data: parsed.data,
        });
      } else {
        parts.push({
          type: 'text',
          text: `[Image URL reference: ${block.image_url.url}]`,
        });
      }
    }
  }
  return parts;
}

function formatGeminiError(err: unknown): GeminiAPIError {
  if (err instanceof GeminiAPIError) return err;
  const message = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
    return new GeminiAPIError(
      'Gemini API rejected the key. Please check GEMINI_API_KEY in Settings > Secrets.',
      403,
    );
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
    return new GeminiAPIError(
      'Gemini API quota reached. Try switching to gemini-3.5-flash-lite or check your billing tier in Settings > Secrets.',
      429,
    );
  }
  if (/NOT_FOUND|404/i.test(message)) {
    return new GeminiAPIError(
      `Gemini model not found: ${message}`,
      404,
    );
  }
  return new GeminiAPIError(`Gemini API error: ${message}`, 502);
}

export interface ChatOptions {
  model?: string;
  systemInstruction?: string;
  jsonSchema?: Record<string, unknown>;
}

export async function chat(
  messages: LLMMessage[],
  options: ChatOptions = {},
): Promise<ChatResult> {
  const ai = getClient();
  const model = resolveModel(options.model);

  const systemParts: string[] = [];
  if (options.systemInstruction?.trim()) {
    systemParts.push(options.systemInstruction.trim());
  }

  const nonSystem = messages.filter((m) => {
    if (m.role === 'system') {
      if (typeof m.content === 'string' && m.content.trim()) {
        systemParts.push(m.content.trim());
      }
      return false;
    }
    return true;
  });

  const systemInstruction = systemParts.join('\n\n') || undefined;

  let input: string | Array<Record<string, unknown>>;
  if (nonSystem.length === 1 && nonSystem[0].role === 'user') {
    const only = nonSystem[0].content;
    input = typeof only === 'string' ? only : toInteractionContentParts(only);
  } else {
    input = nonSystem.map((m) => ({
      type: m.role === 'assistant' ? 'model_output' : 'user_input',
      content: toInteractionContentParts(m.content),
    }));
  }

  const request = {
    model,
    input: input as Parameters<typeof ai.interactions.create>[0]['input'],
    store: false as const,
    ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
    ...(options.jsonSchema
      ? {
          response_format: {
            type: 'text' as const,
            mime_type: 'application/json' as const,
            schema: options.jsonSchema,
          },
        }
      : {}),
  };

  try {
    const interaction = await ai.interactions.create(request);

    return {
      content: interaction.output_text ?? '',
      model,
      routed_via: 'gemini',
    };
  } catch (err) {
    throw formatGeminiError(err);
  }
}

export function listModels(): string[] {
  return [...AVAILABLE_MODELS];
}
