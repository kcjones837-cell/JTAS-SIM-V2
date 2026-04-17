// ═══════════════════════════════════════════════════════════════
// Scoring — computes session score from step results
// PURE COMPUTATION.
// ═══════════════════════════════════════════════════════════════

import type { CASStepId, StepResults, ScoringInput, ScoringOutput } from './types';
import { CAS_STEP_ORDER } from './types';

const REQUIRED_STEPS: CASStepId[] = [
  'checkin', 'situation', 'gameplan', 'nineline', 'remarks',
  'readback', 'correlate', 'attack', 'bda',
];

const HARD_VIOLATION_PENALTY = 15;
const SOFT_VIOLATION_PENALTY = 3;
const COMPLETION_WEIGHT = 30;
const CORRECTNESS_WEIGHT = 70;
const PASSING_THRESHOLD = 70;

export function computeScore(input: ScoringInput): ScoringOutput {
  const visited = CAS_STEP_ORDER.filter(s => input.stepResults[s].visited);
  const correct = CAS_STEP_ORDER.filter(s => input.stepResults[s].visited && input.stepResults[s].correct);
  const missing = REQUIRED_STEPS.filter(s => !input.stepResults[s].visited);

  const completionScore = (visited.length / CAS_STEP_ORDER.length) * COMPLETION_WEIGHT;
  const correctnessScore = visited.length === 0 ? 0 : (correct.length / visited.length) * CORRECTNESS_WEIGHT;
  const penalties = input.hardViolationCount * HARD_VIOLATION_PENALTY + input.softViolationCount * SOFT_VIOLATION_PENALTY;
  const score = Math.max(0, Math.round(completionScore + correctnessScore - penalties));

  let grade: 'GO' | 'NO-GO' | 'INCOMPLETE';
  if (visited.length === 0) grade = 'INCOMPLETE';
  else if (input.hardViolationCount > 0) grade = 'NO-GO';
  else grade = score >= PASSING_THRESHOLD ? 'GO' : 'NO-GO';

  return { score, grade, stepsVisited: visited, stepsCorrect: correct, stepsMissing: missing };
}
