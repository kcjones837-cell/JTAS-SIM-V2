// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — LLM Provider Abstraction
// Single interface for cloud (dev) and local (air-gap) LLMs
// Swap via config, not code changes
// ═══════════════════════════════════════════════════════════════

import type { AnthropicApiResponse, OllamaApiResponse } from '../../shared/ipc';

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMRequest {
  messages: LLMMessage[];
  temperature?: number;      // 0.0-1.0, default 0.3 for doctrinal accuracy
  maxTokens?: number;        // default 500 for radio calls
  actor: ActorProfile;       // which AI character is responding
}

export interface LLMResponse {
  content: string;
  tokensUsed: number;
  latency_ms: number;
  provider: string;
}

export interface ActorProfile {
  role: 'pilot' | 'fdo' | 'gfc' | 'instructor';
  callsign: string;
  platform?: string;         // e.g., "FA-18E" for pilot
  personality: 'strict' | 'standard' | 'relaxed';
}

// ── Provider Interface ──

export interface LLMProvider {
  name: string;
  initialize(): Promise<void>;
  generate(request: LLMRequest): Promise<LLMResponse>;
  isAvailable(): Promise<boolean>;
  shutdown(): Promise<void>;
}

// ── Cloud Provider (Dev/Online) ──

export class CloudLLMProvider implements LLMProvider {
  name = 'cloud';
  private apiKey: string;
  private baseUrl: string;
  private defaultModel: string;
  private modelByRole: Record<string, string>;

  constructor(config: {
    apiKey: string;
    baseUrl?: string;
    defaultModel?: string;
    modelByRole?: Record<string, string>;
  }) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl || 'https://api.anthropic.com/v1/messages';
    this.defaultModel = config.defaultModel || 'claude-sonnet-4-20250514';
    this.modelByRole = config.modelByRole || {};
  }

  async initialize(): Promise<void> {
    // Verify API key works
    const available = await this.isAvailable();
    if (!available) throw new Error('Cloud LLM not available — check API key');
  }

  async generate(request: LLMRequest): Promise<LLMResponse> {
    const start = Date.now();
    const model = this.modelByRole[request.actor.role] || this.defaultModel;

    const response = await fetch(this.baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: request.maxTokens || 500,
        temperature: request.temperature ?? 0.3,
        system: request.messages.find(m => m.role === 'system')?.content || '',
        messages: request.messages
          .filter(m => m.role !== 'system')
          .map(m => ({ role: m.role, content: m.content })),
      }),
    });

    const data = (await response.json()) as AnthropicApiResponse;
    const content = data.content?.[0]?.text || '';

    return {
      content,
      tokensUsed: (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0),
      latency_ms: Date.now() - start,
      provider: this.name,
    };
  }

  async isAvailable(): Promise<boolean> {
    try {
      const response = await fetch(this.baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: this.defaultModel,
          max_tokens: 10,
          messages: [{ role: 'user', content: 'ping' }],
        }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async shutdown(): Promise<void> {
    // No cleanup needed for cloud
  }
}

// ── Local Provider (Air-Gap / Ollama) ──

export class LocalLLMProvider implements LLMProvider {
  name = 'local';
  private baseUrl: string;
  private model: string;

  constructor(config?: { baseUrl?: string; model?: string }) {
    this.baseUrl = config?.baseUrl || 'http://localhost:11434/api/chat';
    this.model = config?.model || 'llama3.1:8b';
  }

  async initialize(): Promise<void> {
    const available = await this.isAvailable();
    if (!available) {
      console.warn('Local LLM (Ollama) not available. Ensure Ollama is running.');
    }
  }

  async generate(request: LLMRequest): Promise<LLMResponse> {
    const start = Date.now();

    const response = await fetch(this.baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages: request.messages.map(m => ({
          role: m.role,
          content: m.content,
        })),
        stream: false,
        options: {
          temperature: request.temperature ?? 0.3,
          num_predict: request.maxTokens || 500,
        },
      }),
    });

    const data = (await response.json()) as OllamaApiResponse;

    return {
      content: data.message?.content || '',
      tokensUsed: (data.eval_count ?? 0) + (data.prompt_eval_count ?? 0),
      latency_ms: Date.now() - start,
      provider: this.name,
    };
  }

  async isAvailable(): Promise<boolean> {
    try {
      const response = await fetch('http://localhost:11434/api/tags');
      return response.ok;
    } catch {
      return false;
    }
  }

  async shutdown(): Promise<void> {
    // No cleanup needed
  }
}

// ── Provider Factory ──

export type LLMProviderType = 'cloud' | 'local';

export function createLLMProvider(
  type: LLMProviderType,
  config: Record<string, string>
): LLMProvider {
  switch (type) {
    case 'cloud':
      return new CloudLLMProvider({
        apiKey: config.apiKey || '',
        baseUrl: config.baseUrl,
        defaultModel: config.defaultModel,
        modelByRole: config.modelByRole ? JSON.parse(config.modelByRole) : undefined,
      });
    case 'local':
      return new LocalLLMProvider({
        baseUrl: config.baseUrl,
        model: config.model,
      });
    default:
      throw new Error(`Unknown LLM provider type: ${type}`);
  }
}
