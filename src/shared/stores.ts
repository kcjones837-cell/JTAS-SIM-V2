// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Zustand State Stores
// Shared state for session, comms, and tactical picture
// All components read from and write to these stores
// ═══════════════════════════════════════════════════════════════

// NOTE: Zustand uses this pattern:
//   const useStore = create<StoreType>((set, get) => ({ ... }))
//   const value = useStore(state => state.someValue)
//   const action = useStore(state => state.someAction)
//
// This file defines the store shapes. The actual create() calls
// happen after Zustand is installed via npm install.
// For now, these are the type definitions and initial states.

import type {
  Session, CASStep, Transmission, NineLine, ControlType,
  AircraftEntity, FriendlyUnit, EnemyTarget, FiringUnit,
  ActiveFSCM, DoctrineViolation, SessionScore, Scenario,
  ActorRole, RadioNet, MarkType,
} from './types';

// ═══════════════════════════════════════════
// Session Store — overall training session state
// ═══════════════════════════════════════════

export interface SessionState {
  // State
  sessionId: string | null;
  scenarioId: string | null;
  status: 'idle' | 'active' | 'paused' | 'complete' | 'aborted';
  currentStep: CASStep;
  startTime: string | null;
  traineeName: string;
  controlType: ControlType;

  // Actions
  startSession: (scenarioId: string, traineeName: string) => void;
  setStep: (step: CASStep) => void;
  advanceStep: () => void;
  pauseSession: () => void;
  resumeSession: () => void;
  endSession: () => void;
  abortSession: () => void;
}

// Canonical 12-step CAS execution flow — single source of truth.
export const CAS_STEP_ORDER: CASStep[] = [
  'routing_in',
  'checkin',
  'situation',
  'gameplan',
  'nineline',
  'remarks',
  'readback',
  'correlate',
  'attack',
  'assess',
  'bda',
  'routing_out',
];

export const STEP_LABELS: Record<CASStep, string> = {
  routing_in:  '1. ROUTING/SOF',
  checkin:     '2. CHECK-IN',
  situation:   '3. SITUATION UPDATE',
  gameplan:    '4. GAME PLAN',
  nineline:    '5. 9-LINE',
  remarks:     '6. REMARKS',
  readback:    '7. READBACKS',
  correlate:   '8. CORRELATION',
  attack:      '9. ATTACK',
  assess:      '10. ASSESS',
  bda:         '11. BDA',
  routing_out: '12. ROUTING/SOF',
};

export const STEP_SHORT_LABELS: Record<CASStep, string> = {
  routing_in:  'ROUTING/SOF',
  checkin:     'CHECK-IN',
  situation:   'SITUATION UPDATE',
  gameplan:    'GAME PLAN',
  nineline:    '9-LINE',
  remarks:     'REMARKS',
  readback:    'READBACKS',
  correlate:   'CORRELATION',
  attack:      'ATTACK',
  assess:      'ASSESS',
  bda:         'BDA',
  routing_out: 'ROUTING/SOF',
};

// ═══════════════════════════════════════════
// Comms Store — radio communications state
// ═══════════════════════════════════════════

export interface CommsState {
  // State
  transmissions: Transmission[];
  activeNet: RadioNet;
  isTransmitting: boolean;
  pendingResponse: boolean;       // Waiting for AI response

  // Actions
  addTransmission: (tx: Transmission) => void;
  setActiveNet: (net: RadioNet) => void;
  setTransmitting: (value: boolean) => void;
  setPendingResponse: (value: boolean) => void;
  clearTransmissions: () => void;
}

// ═══════════════════════════════════════════
// Tactical Store — the battlefield picture
// ═══════════════════════════════════════════

export interface TacticalState {
  // State
  aircraft: AircraftEntity[];
  friendlies: FriendlyUnit[];
  enemies: EnemyTarget[];
  firingUnits: FiringUnit[];
  fscms: ActiveFSCM[];

  // 9-Line state
  nineLine: Partial<NineLine>;
  nineLineComplete: boolean;

  // Actions
  setAircraft: (aircraft: AircraftEntity[]) => void;
  updateAircraft: (id: string, updates: Partial<AircraftEntity>) => void;
  setFriendlies: (units: FriendlyUnit[]) => void;
  setEnemies: (targets: EnemyTarget[]) => void;
  setFiringUnits: (units: FiringUnit[]) => void;
  setFSCMs: (fscms: ActiveFSCM[]) => void;
  updateNineLine: (field: keyof NineLine, value: NineLine[keyof NineLine]) => void;
  clearNineLine: () => void;
  loadScenario: (data: Scenario) => void;
}

// ═══════════════════════════════════════════
// Doctrine Store — validation state
// ═══════════════════════════════════════════

export interface DoctrineState {
  // State
  violations: DoctrineViolation[];
  warnings: string[];
  score: SessionScore | null;

  // Actions
  addViolation: (violation: DoctrineViolation) => void;
  addWarning: (warning: string) => void;
  setScore: (score: SessionScore) => void;
  clearAll: () => void;
}

// ═══════════════════════════════════════════
// App Config Store — settings
// ═══════════════════════════════════════════

export interface AppConfigState {
  // State
  llmProvider: 'cloud' | 'local';
  llmApiKey: string;
  llmModel: string;
  audioMode: 'text' | 'voice';
  mapTileUrl: string;
  difficulty: 'easy' | 'medium' | 'hard';

  // Actions
  setLLMProvider: (provider: 'cloud' | 'local') => void;
  setApiKey: (key: string) => void;
  setAudioMode: (mode: 'text' | 'voice') => void;
  setDifficulty: (diff: 'easy' | 'medium' | 'hard') => void;
  setMapTileUrl: (url: string) => void;
}

export const DEFAULT_CONFIG: Omit<AppConfigState, 'setLLMProvider' | 'setApiKey' | 'setAudioMode' | 'setDifficulty' | 'setMapTileUrl'> = {
  llmProvider: 'cloud',
  llmApiKey: '',
  llmModel: 'claude-sonnet-4-20250514',
  audioMode: 'text',
  mapTileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  difficulty: 'easy',
};
