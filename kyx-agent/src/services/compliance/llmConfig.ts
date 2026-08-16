import 'dotenv/config';
import OpenAI from 'openai';

export interface LlmConfigOptions {
  apiKey?: string;
  baseURL?: string;
  model?: string;
}

export interface LlmClientInstance {
  client: OpenAI;
  model: string;
  provider: 'openai' | 'nvidia';
}

export const DEFAULT_NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const DEFAULT_NVIDIA_MODEL = 'meta/llama-3.3-70b-instruct';

/**
 * Creates an LLM client:
 * 1. Checks for OpenAI API Key (OPENAI_API_KEY).
 * 2. If not provided, falls back to NVIDIA NIM Free API using NVIDIA_API_KEY from .env.
 * 3. In test environments (NODE_ENV=test) without explicit keys, skips remote calls to avoid unit test timeouts.
 */
export function createLlmClient(options?: LlmConfigOptions): LlmClientInstance | null {
  const isTest = process.env.NODE_ENV === 'test';
  const openaiKey = options?.apiKey || process.env.OPENAI_API_KEY;

  if (openaiKey) {
    return {
      client: new OpenAI({
        apiKey: openaiKey,
        baseURL: options?.baseURL || process.env.OPENAI_BASE_URL,
        timeout: 10000
      }),
      model: options?.model || process.env.OPENAI_MODEL || 'gpt-4o',
      provider: 'openai'
    };
  }

  // If in test environment without explicitly configured keys, skip remote API calls
  if (isTest && !options?.apiKey) {
    return null;
  }

  const nvidiaKey = options?.apiKey || process.env.NVIDIA_API_KEY;
  if (nvidiaKey) {
    return {
      client: new OpenAI({
        apiKey: nvidiaKey,
        baseURL: options?.baseURL || process.env.NVIDIA_BASE_URL || DEFAULT_NVIDIA_BASE_URL,
        timeout: 10000
      }),
      model: options?.model || process.env.NVIDIA_MODEL || DEFAULT_NVIDIA_MODEL,
      provider: 'nvidia'
    };
  }

  return null;
}

/**
 * Safely parses JSON returned by LLM responses, stripping optional markdown code fences
 */
export function parseLlmJsonResponse<T = any>(raw: string): T {
  let text = (raw || '').trim();
  if (text.startsWith('```json')) {
    text = text.replace(/^```json\s*/i, '').replace(/```\s*$/, '');
  } else if (text.startsWith('```')) {
    text = text.replace(/^```\s*/i, '').replace(/```\s*$/, '');
  }
  return JSON.parse(text.trim());
}
