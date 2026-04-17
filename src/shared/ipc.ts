// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — IPC Channel Definitions & Payload Types
// Single source of truth for all Electron IPC communication
// ═══════════════════════════════════════════════════════════════

import type { CASStep, Scenario, AircraftEntity, DoctrineViolation, StepResults } from './types';

// ── IPC Channel Constants ──

export const IPC_CHANNELS = {
  // Database / Doctrine queries
  DB_QUERY: 'db:query',
  DB_CATEGORIES: 'db:categories',
  DB_SEARCH_BREVITY: 'db:search-brevity',
  DB_GET_AIRCRAFT: 'db:get-aircraft',
  DB_GET_WEAPON: 'db:get-weapon',
  DB_GET_DOCTRINE_RULES: 'db:get-doctrine-rules',
  DB_GET_SCENARIOS: 'db:get-scenarios',
  DB_GET_SCENARIO: 'db:get-scenario',

  // Session lifecycle
  SESSION_START_SCENARIO: 'session:start-scenario',
  SESSION_START: 'session:start',
  SESSION_END: 'session:end',
  SESSION_GET_ACTIVE: 'session:get-active',
  SESSION_SET_STEP: 'session:set-step',

  // Communications
  COMMS_JTAC_SEND: 'comms:jtac-send',
  COMMS_SEND: 'comms:send',
  COMMS_RECEIVE: 'comms:receive',

  // Doctrine validation
  DOCTRINE_VIOLATION: 'doctrine:violation',
  DB_GET_SESSION_VIOLATIONS: 'db:get-session-violations',
  SESSION_GET_SNAPSHOT_DATA: 'session:get-snapshot-data',
} as const;

// ── API Payload Types ──

export interface ScenarioSummary {
  id: string;
  name: string;
  description: string;
  difficulty: string;
}

export interface SessionStartResult {
  sessionId: string;
  scenario: Scenario;
  aircraft: AircraftEntity;
  jtacCallsign: string;
  currentStep: CASStep;
  engagementId: string;
  completedSteps: CASStep[];
}

export interface ActiveSessionInfo {
  sessionId: string;
  scenarioId: string;
  aircraft: AircraftEntity;
  jtacCallsign: string;
  currentStep: CASStep;
}

export interface JtacSendPayload {
  content: string;
  currentStep: CASStep;
}

export interface PilotResponseResult {
  content: string;
  pilotCallsign: string;
  tokensUsed: number;
  latency_ms: number;
  error?: string;
  activeStep: CASStep;        // The step that is "active" right now (highest match)
  matchedSteps: CASStep[];    // All CAS steps detected in this exchange
  completedSteps: CASStep[];  // Full set of completed steps for the active engagement
}

export interface TransmissionInput {
  sessionId: string;
  timestamp?: string;
  senderRole: string;
  senderCallsign: string;
  receiverRole?: string;
  receiverCallsign?: string;
  radioNet?: string;
  content: string;
  casStep?: CASStep;
  doctrineFlags?: string;
}

export interface ViolationInput {
  sessionId: string;
  transmissionId?: string;
  ruleId: string;
  ruleName: string;
  severity: 'hard' | 'soft';
  description: string;
  doctrineReference?: string;
  casStep?: CASStep;
  timestamp?: string;
}

export interface SnapshotData {
  stepResults: StepResults;
  violations: DoctrineViolation[];
}

// ── Doctrine Data Types ──

export interface BrevityCode {
  term: string;
  definition: string;
  source?: string;
}

export interface DoctrineRuleSet {
  hardRequirements: DoctrineRule[];
  softRequirements: DoctrineRule[];
}

export interface DoctrineRule {
  id: string;
  name: string;
  description: string;
  reference?: string;
  severity?: 'hard' | 'soft';
}

// ── LLM Provider Response Types ──

export interface AnthropicApiResponse {
  content?: Array<{ type: string; text: string }>;
  usage?: { input_tokens: number; output_tokens: number };
  error?: { type: string; message: string };
}

export interface OllamaApiResponse {
  message?: { role: string; content: string };
  eval_count?: number;
  prompt_eval_count?: number;
}

// ── Renderer API Surface ──

export interface JTACSimAPI {
  getDoctrineData: (category: string) => Promise<unknown>;
  getCategories: () => Promise<string[]>;
  searchBrevity: (term: string) => Promise<BrevityCode[]>;
  getAircraft: (platform: string) => Promise<unknown>;
  getWeapon: (weaponId: string) => Promise<unknown>;
  getDoctrineRules: (severity?: string) => Promise<DoctrineRule[]>;
  getScenarios: () => Promise<ScenarioSummary[]>;
  getScenario: (id: string) => Promise<ScenarioSummary | null>;
  startScenarioSession: (scenarioFile: string) => Promise<SessionStartResult>;
  startSession: (scenarioId: string, traineeName?: string) => Promise<string>;
  endSession: (sessionId: string, scoreData?: string) => Promise<void>;
  getActiveSession: () => Promise<ActiveSessionInfo | null>;
  setStep: (step: CASStep) => Promise<void>;
  sendJtacMessage: (content: string, currentStep: CASStep) => Promise<PilotResponseResult>;
  sendTransmission: (transmission: TransmissionInput) => Promise<string>;
  onReceiveTransmission: (callback: (transmission: TransmissionInput) => void) => () => void;
  logViolation: (violation: ViolationInput) => Promise<string>;
  onDoctrineViolation: (callback: (violation: ViolationInput) => void) => () => void;
  getSessionViolations: (sessionId: string) => Promise<DoctrineViolation[]>;
  getSnapshotData: (sessionId: string) => Promise<SnapshotData | null>;
}
