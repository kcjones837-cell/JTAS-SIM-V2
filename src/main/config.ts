// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Application Configuration
// Single source for all environment-dependent settings
// Dev vs Production, Cloud vs Air-Gap, Online vs Offline
// ═══════════════════════════════════════════════════════════════

import * as path from 'path';
import { app } from 'electron';

const isDev = process.env.NODE_ENV === 'development' || !app?.isPackaged;

export interface AppConfig {
  // ── Environment ──
  isDev: boolean;
  version: string;

  // ── Paths ──
  dbPath: string;
  dataDir: string;
  userDataDir: string;

  // ── LLM ──
  llm: {
    provider: 'cloud' | 'local';
    cloud: {
      apiKey: string;
      baseUrl: string;
      defaultModel: string;
      modelByRole: Record<string, string>;
    };
    local: {
      baseUrl: string;
      model: string;
    };
  };

  // ── Audio ──
  audio: {
    mode: 'text' | 'voice';
    stt: {
      provider: 'none' | 'whisper_cloud' | 'whisper_local';
      model?: string;
    };
    tts: {
      provider: 'none' | 'openai' | 'piper';
      voices: Record<string, string>;  // actor role -> voice ID
    };
  };

  // ── Map ──
  map: {
    tileUrl: string;
    offlineTilesPath?: string;
    defaultCenter: [number, number];
    defaultZoom: number;
  };

  // ── Training ──
  training: {
    defaultDifficulty: 'easy' | 'medium' | 'hard';
    aiRealism: number;           // 0.0 (perfect doctrine) to 1.0 (full human error)
    maxSessionDuration_min: number;
  };
}

export function loadConfig(): AppConfig {
  const userDataDir = isDev
    ? path.join(__dirname, '..', '..')
    : app.getPath('userData');

  return {
    isDev,
    version: '0.1.0',

    dbPath: path.join(userDataDir, 'jtac-sim.db'),
    dataDir: isDev
      ? path.join(__dirname, '..', '..', 'data')
      : path.join(process.resourcesPath, 'data'),
    userDataDir,

    llm: {
      provider: (process.env.LLM_PROVIDER as 'cloud' | 'local') || 'cloud',
      cloud: {
        apiKey: process.env.LLM_API_KEY || '',
        baseUrl: process.env.LLM_BASE_URL || 'https://api.anthropic.com/v1/messages',
        defaultModel: process.env.LLM_MODEL || 'claude-sonnet-4-20250514',
        modelByRole: {
          pilot: 'claude-sonnet-4-20250514',
          fdo: 'claude-sonnet-4-20250514',
          gfc: 'claude-haiku-4-5-20251001',
          instructor: 'claude-haiku-4-5-20251001',
          debriefer: 'claude-opus-4-6',
        },
      },
      local: {
        baseUrl: process.env.OLLAMA_URL || 'http://localhost:11434/api/chat',
        model: process.env.OLLAMA_MODEL || 'llama3.1:8b',
      },
    },

    audio: {
      mode: 'text',              // Phase 1: text only
      stt: { provider: 'none' },
      tts: {
        provider: 'none',
        voices: {
          pilot: 'onyx',         // Deep, confident male voice
          fdo: 'echo',           // Calm, measured voice
          gfc: 'fable',          // Urgent, commanding voice
          instructor: 'nova',    // Clear, instructional voice
        },
      },
    },

    map: {
      tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      offlineTilesPath: undefined,  // Set for air-gap deployment
      defaultCenter: [33.5, 44.4],  // Baghdad area — generic training location
      defaultZoom: 12,
    },

    training: {
      defaultDifficulty: 'easy',
      aiRealism: 0.0,            // Phase 1: perfect doctrine, zero human error
      maxSessionDuration_min: 120,
    },
  };
}
