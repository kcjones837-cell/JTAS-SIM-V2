// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Active Session State
// Shared singleton used by session and comms handlers
// ═══════════════════════════════════════════════════════════════

import type {
  AircraftEntity, CASStep, Engagement, Scenario, StepResult, StepResults,
} from '../../shared/types';
import type { LLMMessage } from '../ai/llm-provider';
import type { PilotEngine, ScenarioContext } from '../ai/pilot-engine';
import type { DoctrineEvaluator } from '../engines/doctrine-evaluator';
import { CAS_STEP_ORDER } from '../../shared/stores';

export interface DoctrineEvaluatorState {
  clearedHotReceived: boolean;
  correlationCalled: boolean;
  inCalledWithoutClearance: boolean;
  weaponReleased: boolean;
  dangerCloseDeclared: boolean;
  restrictionsPassed: string[];     // FAH, TOT, etc. that JTAC stated
  restrictionsReadBack: string[];   // Restrictions pilot echoed
  nineLinePassed: boolean;
}

export interface ActiveSession {
  sessionId: string;
  scenarioId: string;
  scenario: Scenario;
  aircraft: AircraftEntity;
  jtacCallsign: string;
  currentStep: CASStep;
  engagement: Engagement;
  pilotEngine: PilotEngine;
  conversationHistory: LLMMessage[];
  scenarioContext: ScenarioContext;
  stepResults: StepResults;
  doctrineState: DoctrineEvaluatorState;
  doctrineEvaluator: DoctrineEvaluator;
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

export function generateTxId(): string {
  return `tx_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
}

export function addCompletedSteps(session: ActiveSession, steps: CASStep[]): void {
  for (const step of steps) {
    if (!session.engagement.completedSteps.includes(step)) {
      session.engagement.completedSteps.push(step);
    }
  }
}

// ── Step Result Helpers ──

export function createEmptyStepResults(): StepResults {
  const results = {} as StepResults;
  for (const step of CAS_STEP_ORDER) {
    results[step] = { visited: false, correct: false, violations: [], notes: [] };
  }
  return results;
}

export function createEmptyDoctrineState(): DoctrineEvaluatorState {
  return {
    clearedHotReceived: false,
    correlationCalled: false,
    inCalledWithoutClearance: false,
    weaponReleased: false,
    dangerCloseDeclared: false,
    restrictionsPassed: [],
    restrictionsReadBack: [],
    nineLinePassed: false,
  };
}

export function markStepVisited(session: ActiveSession, step: CASStep): void {
  session.stepResults[step].visited = true;
}

/**
 * Sets correctness for a step. Only flips to `true` if not already marked
 * incorrect — one violation taints the step for the rest of the session.
 */
export function setStepCorrect(session: ActiveSession, step: CASStep, correct: boolean): void {
  const current = session.stepResults[step];
  if (correct && current.violations.length > 0) {
    current.correct = false;
    return;
  }
  current.correct = correct;
}

export function addStepViolation(session: ActiveSession, step: CASStep, ruleId: string): void {
  const result = session.stepResults[step];
  if (!result.violations.includes(ruleId)) result.violations.push(ruleId);
  result.correct = false;
}

export function addStepNote(session: ActiveSession, step: CASStep, note: string): void {
  const result = session.stepResults[step];
  if (!result.notes.includes(note)) result.notes.push(note);
}
