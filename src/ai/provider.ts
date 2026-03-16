import type { ChatMessage, AIProviderConfig, ChromeAIOptions, CustomProviderOptions, ExternalAIHandler } from '../types';

/** Unified AI provider interface */
export interface AIProvider {
  chat(messages: ChatMessage[], signal?: AbortSignal): Promise<string>;
  destroy(): void;
}

// ─── Chrome Built-in AI ───────────────────────────────────────────────────────

/**
 * ChromeAIProvider – uses the `window.ai` Prompt API (Chrome 127+).
 * Falls back gracefully if the API is not available.
 * See https://developer.chrome.com/docs/ai/built-in
 */
export class ChromeAIProvider implements AIProvider {
  private session: any = null;
  private options: ChromeAIOptions;

  constructor(options: ChromeAIOptions = {}) {
    this.options = options;
  }

  async chat(messages: ChatMessage[], signal?: AbortSignal): Promise<string> {
    const ai = (globalThis as any).ai ?? (globalThis as any).model;
    if (!ai) {
      throw new Error('Chrome Built-in AI is not available. Ensure Chrome 127+ with AI features enabled.');
    }

    // Build the session lazily (system prompt must be set at creation time)
    if (!this.session) {
      const systemMessages = messages.filter(m => m.role === 'system');
      const systemPrompt = systemMessages.map(m => m.content).join('\n\n');

      const capabilities = await (ai.languageModel ?? ai).capabilities?.() ?? {};
      if (capabilities.available === 'no') {
        throw new Error('Chrome AI model is not available on this device.');
      }

      this.session = await (ai.languageModel ?? ai).create({
        systemPrompt,
        temperature: this.options.temperature,
        topK: this.options.topK,
      });
    }

    // Convert message history to a single prompt string for the Prompt API
    const userMessages = messages.filter(m => m.role !== 'system');
    const prompt = userMessages.map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`).join('\n\n');

    const result = await this.session.prompt(prompt, { signal });
    return typeof result === 'string' ? result : String(result);
  }

  destroy(): void {
    if (this.session?.destroy) {
      this.session.destroy();
    }
    this.session = null;
  }
}

// ─── Custom HTTP Provider ─────────────────────────────────────────────────────

/**
 * CustomProvider – sends messages to any OpenAI-compatible chat endpoint.
 */
export class CustomProvider implements AIProvider {
  private endpoint: string;
  private options: CustomProviderOptions;

  constructor(endpoint: string, options: CustomProviderOptions = {}) {
    this.endpoint = endpoint;
    this.options = options;
  }

  async chat(messages: ChatMessage[], signal?: AbortSignal): Promise<string> {
    const body = this.options.transformRequest
      ? this.options.transformRequest(messages)
      : {
          model: this.options.model || 'gpt-3.5-turbo',
          messages,
          temperature: this.options.temperature ?? 0.7,
          max_tokens: this.options.maxTokens ?? 2048,
        };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...this.options.headers,
    };
    if (this.options.apiKey) {
      headers['Authorization'] = `Bearer ${this.options.apiKey}`;
    }

    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      throw new Error(`AI provider error: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();

    if (this.options.transformResponse) {
      return this.options.transformResponse(data);
    }

    // Default: OpenAI-compatible response shape
    return data.choices?.[0]?.message?.content ?? JSON.stringify(data);
  }

  destroy(): void {
    // stateless
  }
}

// ─── External Handler Provider ────────────────────────────────────────────────

/**
 * ExternalProvider – wraps a user-supplied handler function.
 */
export class ExternalProvider implements AIProvider {
  private handler: ExternalAIHandler;

  constructor(handler: ExternalAIHandler) {
    this.handler = handler;
  }

  async chat(messages: ChatMessage[], signal?: AbortSignal): Promise<string> {
    const result = this.handler(messages, signal);

    if (result instanceof Promise) {
      return result;
    }

    // AsyncIterable – collect all chunks
    let text = '';
    for await (const chunk of result) {
      text += chunk;
      if (signal?.aborted) break;
    }
    return text;
  }

  destroy(): void {
    // stateless
  }
}

// ─── Factory ──────────────────────────────────────────────────────────────────

export function createProvider(config: AIProviderConfig): AIProvider {
  switch (config.type) {
    case 'chrome-ai':
      return new ChromeAIProvider(config.options);
    case 'custom':
      return new CustomProvider(config.endpoint, config.options);
    case 'external':
      return new ExternalProvider(config.handler);
    default:
      throw new Error(`Unknown AI provider type: ${(config as any).type}`);
  }
}
