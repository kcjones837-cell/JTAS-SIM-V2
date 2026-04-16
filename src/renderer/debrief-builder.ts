// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Debrief Builder
// Assembles the debrief report from two sources:
//   1. Event log (transcript + step visits) — from the renderer event bus
//   2. Debrief data (stepResults + violations) — from main process (DB-backed)
// ═══════════════════════════════════════════════════════════════

import type { SimEvent } from '../shared/event-bus';
import type { CASStep, DoctrineViolation, StepResult, StepResults } from '../shared/types';
import type { DebriefData } from '../shared/ipc';
import { CAS_STEP_ORDER, STEP_LABELS } from '../shared/stores';

export type Grade = 'GO' | 'NO-GO' | 'INCOMPLETE';

export interface DebriefReport {
  grade: Grade;
  score: number;
  stepsVisited: CASStep[];
  stepsCorrect: CASStep[];
  stepsMissing: CASStep[];
  stepNotes: StepNote[];
  hardViolations: DoctrineViolation[];
  softViolations: DoctrineViolation[];
  sustains: string[];
  improves: string[];
  totalTransmissions: number;
  jtacTransmissions: number;
  pilotTransmissions: number;
}

export interface StepNote {
  step: CASStep;
  label: string;
  status: 'completed' | 'missing' | 'partial';
  visited: boolean;
  correct: boolean;
  notes: string[];
  violations: string[];
}

const REQUIRED_STEPS: CASStep[] = [
  'checkin', 'situation', 'gameplan', 'nineline', 'remarks', 'readback', 'correlate', 'attack', 'bda',
];

const HARD_VIOLATION_PENALTY = 15;
const SOFT_VIOLATION_PENALTY = 3;
const COMPLETION_WEIGHT = 30;
const CORRECTNESS_WEIGHT = 70;
const PASSING_THRESHOLD = 70;

export function buildDebrief(events: SimEvent[], data: DebriefData): DebriefReport {
  const jtacTransmissions = events.filter(e => e.type === 'comms:jtac_transmitted').length;
  const pilotTransmissions = events.filter(e => e.type === 'comms:pilot_responded').length;
  const totalTransmissions = jtacTransmissions + pilotTransmissions;

  const stepResults = mergeVisitedFromEvents(data.stepResults, events);
  const stepsVisited = CAS_STEP_ORDER.filter(s => stepResults[s].visited);
  const stepsCorrect = CAS_STEP_ORDER.filter(s => stepResults[s].correct);
  const stepsMissing = REQUIRED_STEPS.filter(s => !stepResults[s].visited);

  const hardViolations = data.violations.filter(v => v.severity === 'hard');
  const softViolations = data.violations.filter(v => v.severity === 'soft');

  const score = computeScore(stepResults, hardViolations.length, softViolations.length);
  const grade = determineGrade(score, hardViolations.length, totalTransmissions);
  const stepNotes = buildStepNotes(stepResults);
  const sustains = buildSustains(stepsCorrect, totalTransmissions);
  const improves = buildImproves(stepsMissing, stepResults, hardViolations);

  return {
    grade, score, stepsVisited, stepsCorrect, stepsMissing, stepNotes,
    hardViolations, softViolations, sustains, improves,
    totalTransmissions, jtacTransmissions, pilotTransmissions,
  };
}

// ── Scoring ──

/**
 * New scoring formula (Phase 1 / P1-T7):
 *   completionScore  = (visitedSteps / 12) * 30
 *   correctnessScore = (correctSteps / visitedSteps) * 70   (0 when no visits)
 *   penalties        = hard * -15 + soft * -3
 *   final            = max(0, completion + correctness + penalties)
 *
 * Rationale: a trainee who skips half the steps can only earn 15 of 30
 * on completion. Correctness is measured against what they attempted —
 * doing 6 of 12 steps perfectly cannot carry the whole grade.
 */
function computeScore(results: StepResults, hardCount: number, softCount: number): number {
  const totalSteps = CAS_STEP_ORDER.length;
  const visited = CAS_STEP_ORDER.filter(s => results[s].visited).length;
  const correct = CAS_STEP_ORDER.filter(s => results[s].visited && results[s].correct).length;
  const completionScore = (visited / totalSteps) * COMPLETION_WEIGHT;
  const correctnessScore = visited === 0 ? 0 : (correct / visited) * CORRECTNESS_WEIGHT;
  const penalties = hardCount * HARD_VIOLATION_PENALTY + softCount * SOFT_VIOLATION_PENALTY;
  return Math.max(0, Math.round(completionScore + correctnessScore - penalties));
}

function determineGrade(score: number, hardViolationCount: number, totalTx: number): Grade {
  if (totalTx === 0) return 'INCOMPLETE';
  if (hardViolationCount > 0) return 'NO-GO';
  return score >= PASSING_THRESHOLD ? 'GO' : 'NO-GO';
}

// ── Event-driven "visited" signal ──

/**
 * StepResults from main process already reflect visits from the comms flow.
 * The event log may contain additional visits (e.g. manual step selection
 * events) that never produced a transmission. Merge those in here so the
 * tracker UI and debrief stay in sync with the session recorder.
 */
function mergeVisitedFromEvents(base: StepResults, events: SimEvent[]): StepResults {
  const merged: StepResults = { ...base };
  for (const step of CAS_STEP_ORDER) merged[step] = { ...base[step] };
  for (const e of events) {
    const step = readStepFromEvent(e);
    if (step) merged[step].visited = true;
  }
  return merged;
}

function readStepFromEvent(e: SimEvent): CASStep | null {
  if (e.type === 'step:completed' || e.type === 'step:changed') {
    const field = e.type === 'step:completed' ? 'step' : 'to';
    const raw = e.data[field];
    if (typeof raw === 'string') return raw as CASStep;
  }
  if (e.type === 'comms:jtac_transmitted' || e.type === 'comms:pilot_responded') {
    const raw = e.data.step;
    if (typeof raw === 'string') return raw as CASStep;
  }
  return null;
}

// ── Notes / narrative ──

function buildStepNotes(results: StepResults): StepNote[] {
  return CAS_STEP_ORDER.map(step => resultToNote(step, results[step]));
}

function resultToNote(step: CASStep, r: StepResult): StepNote {
  const required = REQUIRED_STEPS.includes(step);
  let status: 'completed' | 'missing' | 'partial';
  if (!r.visited) status = required ? 'missing' : 'partial';
  else if (r.correct) status = 'completed';
  else status = 'partial';
  return {
    step,
    label: STEP_LABELS[step],
    status,
    visited: r.visited,
    correct: r.correct,
    notes: [...r.notes],
    violations: [...r.violations],
  };
}

function buildSustains(correctSteps: CASStep[], totalTx: number): string[] {
  const sustains: string[] = [];
  if (correctSteps.includes('checkin')) sustains.push('Check-in executed correctly per MNPOPCA.');
  if (correctSteps.includes('nineline')) sustains.push('9-line passed with required lines present.');
  if (correctSteps.includes('readback')) sustains.push('Pilot read back required items (L4, L6, restrictions).');
  if (correctSteps.includes('attack')) sustains.push('Attack sequence executed with proper clearance.');
  if (correctSteps.includes('bda')) sustains.push('BDA provided with specific effects.');
  if (totalTx >= 8) sustains.push('Maintained active radio communication throughout the engagement.');
  if (sustains.length === 0) sustains.push('No notable sustains recorded.');
  return sustains;
}

function buildImproves(
  missing: CASStep[], results: StepResults, hardViolations: DoctrineViolation[],
): string[] {
  const improves: string[] = [];
  for (const step of missing) {
    improves.push(`Execute step "${STEP_LABELS[step]}" — was not observed this session.`);
  }
  for (const step of CAS_STEP_ORDER) {
    const r = results[step];
    if (r.visited && !r.correct) {
      for (const note of r.notes) improves.push(`${STEP_LABELS[step]}: ${note}`);
    }
  }
  if (hardViolations.length > 0) {
    improves.push(`Resolve ${hardViolations.length} hard violation(s) before next training run.`);
  }
  if (improves.length === 0) improves.push('No critical gaps identified. Continue to refine timing and brevity.');
  return improves;
}
