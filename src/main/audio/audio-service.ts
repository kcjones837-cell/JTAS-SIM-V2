// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Audio Service Abstraction
// Phase 1: Text passthrough (no audio)
// Phase 2: Whisper STT input + TTS output
// Interface stays the same across phases
// ═══════════════════════════════════════════════════════════════

// ── Input (Speech-to-Text) Interface ──

export interface STTProvider {
  name: string;
  initialize(): Promise<void>;
  startListening(): Promise<void>;
  stopListening(): Promise<string>;   // Returns transcribed text
  isListening(): boolean;
  isAvailable(): Promise<boolean>;
  shutdown(): Promise<void>;
}

// ── Output (Text-to-Speech) Interface ──

export interface TTSProvider {
  name: string;
  initialize(): Promise<void>;
  speak(text: string, voice: VoiceProfile): Promise<void>;
  stopSpeaking(): void;
  isSpeaking(): boolean;
  isAvailable(): Promise<boolean>;
  shutdown(): Promise<void>;
}

export interface VoiceProfile {
  actor: 'pilot' | 'fdo' | 'gfc' | 'instructor';
  voiceId: string;            // Provider-specific voice identifier
  speed: number;              // 0.5-2.0, default 1.0
  pitch: number;              // 0.5-2.0, default 1.0
  radioEffect: boolean;       // Apply radio static/compression filter
}

// ── Phase 1: Text Passthrough (No Audio) ──

export class TextSTTProvider implements STTProvider {
  name = 'text';

  async initialize(): Promise<void> {}
  async startListening(): Promise<void> {}
  async stopListening(): Promise<string> { return ''; }
  isListening(): boolean { return false; }
  async isAvailable(): Promise<boolean> { return true; }
  async shutdown(): Promise<void> {}
}

export class TextTTSProvider implements TTSProvider {
  name = 'text';

  async initialize(): Promise<void> {}
  async speak(_text: string, _voice: VoiceProfile): Promise<void> {
    // In text mode, "speaking" is just displaying the text in the comms panel
    // The UI handles this — TTS provider does nothing
  }
  stopSpeaking(): void {}
  isSpeaking(): boolean { return false; }
  async isAvailable(): Promise<boolean> { return true; }
  async shutdown(): Promise<void> {}
}

// ── Phase 2 Stubs (implementations built in Phase 2) ──

// WhisperSTTProvider will:
//   - Access microphone via Web Audio API in renderer
//   - Stream audio chunks to Whisper (cloud API or local whisper.cpp)
//   - Return transcribed text
//   - Support push-to-talk keybinding

// OpenAITTSProvider / PiperTTSProvider will:
//   - Convert AI response text to speech audio
//   - Apply radio compression effect (bandpass filter + noise)
//   - Play through system audio with distinct voice per actor
//   - Support interrupt (new transmission cuts off current)

// ── Audio Service (orchestrates STT + TTS) ──

export interface AudioService {
  stt: STTProvider;
  tts: TTSProvider;
  initialize(): Promise<void>;
  shutdown(): Promise<void>;
}

export class JTACAudioService implements AudioService {
  stt: STTProvider;
  tts: TTSProvider;

  constructor(stt: STTProvider, tts: TTSProvider) {
    this.stt = stt;
    this.tts = tts;
  }

  async initialize(): Promise<void> {
    await this.stt.initialize();
    await this.tts.initialize();
  }

  async shutdown(): Promise<void> {
    await this.stt.shutdown();
    await this.tts.shutdown();
  }
}

// ── Factory ──

export type AudioMode = 'text' | 'voice';

export function createAudioService(mode: AudioMode): AudioService {
  switch (mode) {
    case 'text':
      return new JTACAudioService(new TextSTTProvider(), new TextTTSProvider());
    case 'voice':
      // Phase 2: return new JTACAudioService(new WhisperSTTProvider(), new OpenAITTSProvider());
      throw new Error('Voice mode not yet implemented — Phase 2');
    default:
      throw new Error(`Unknown audio mode: ${mode}`);
  }
}
