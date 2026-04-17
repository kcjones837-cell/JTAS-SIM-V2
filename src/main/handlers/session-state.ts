// ═══════════════════════════════════════════════════════════════
// Session State — singleton for the active training session
// Used by handlers to access current session data
// ═══════════════════════════════════════════════════════════════

import type { AircraftEntity, Scenario } from '../../shared/types';
import type { CASStepId, StepResults, DoctrineState, DoctrineRule } from '../../engine/types';
import type { LLMMessage } from '../ai/llm-provider';
import type { PilotAi } from '../ai/pilot-ai';
import type { ScenarioContext } from '../scenario/context-builder';
import type { TransmissionDao } from '../data/transmission-dao';
import type { ViolationDao } from '../data/violation-dao';

export interface ActiveEngagement {
  id: string;
  completedSteps: Set<CASStepId>;
  activeStep: CASStepId;
}

export interface ActiveSession {
  sessionId: string;
  scenarioId: string;
  scenario: Scenario;
  aircraft: AircraftEntity;
  jtacCallsign: string;
  currentStep: CASStepId;
  engagement: ActiveEngagement;
  pilotAi: PilotAi;
  conversationHistory: LLMMessage[];
  scenarioContext: ScenarioContext;
  stepResults: StepResults;
  doctrineState: DoctrineState;
  rules: DoctrineRule[];
  transmissionDao: TransmissionDao;
  violationDao: ViolationDao;
}

let activeSession: ActiveSession | null = null;

export function getActiveSession(): ActiveSession | null {
  return activeSession;
}

export function setActiveSession(session: ActiveSession): void {
  activeSession = session;
}

export function clearActiveSession(): void {
  activeSession = null;
}
