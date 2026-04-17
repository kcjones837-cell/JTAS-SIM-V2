// ═══════════════════════════════════════════════════════════════
// Step Validator — checks whether a step was done correctly
// PURE COMPUTATION. No database, no LLM.
// ═══════════════════════════════════════════════════════════════

import type { CASStepId, DoctrineState, ViolationHit } from './types';

interface ValidationResult {
  correct: boolean;
  note: string;
}

export function validateStep(
  step: CASStepId,
  jtacMsg: string,
  pilotMsg: string,
  state: DoctrineState,
  violations: ViolationHit[]
): ValidationResult {
  // If any violations fired for this step, it's incorrect
  const stepViolations = violations.filter(v => v.casStep === step);
  if (stepViolations.length > 0) {
    return { correct: false, note: stepViolations.map(v => v.description).join('; ') };
  }

  const validator = VALIDATORS[step];
  if (validator) return validator(jtacMsg, pilotMsg, state);
  return { correct: true, note: '' };
}

const VALIDATORS: Partial<Record<CASStepId, (j: string, p: string, s: DoctrineState) => ValidationResult>> = {
  attack: (_j, p, s) => {
    if (/\bin\s+hot\b/i.test(p)) return { correct: false, note: 'Pilot said "IN HOT" — must call "IN" and wait for CLEARED HOT.' };
    if (/\b(\d+\s+away|guns|rifle|pickle)\b/i.test(p) && !s.clearedHotReceived) {
      return { correct: false, note: 'Weapon released without CLEARED HOT.' };
    }
    return { correct: true, note: '' };
  },

  readback: (_j, p, s) => {
    if (!s.nineLinePassed) return { correct: true, note: '' };
    const hasReadback = /\breadback\b/i.test(p) || /\bcopy\s+(?:all\s+)?(?:FAH|final|TOT)/i.test(p) || /\bfrom\s+my\s+sensor\b/i.test(p);
    if (!hasReadback) return { correct: false, note: 'Readback step visited but no readback content detected.' };
    return { correct: true, note: '' };
  },

  correlate: (_j, p, _s) => {
    const hasCorrelation = /\b(tally|captured|spot)\b/i.test(p);
    if (!hasCorrelation) return { correct: false, note: 'Correlation step visited but no TALLY/CAPTURED/SPOT call.' };
    return { correct: true, note: '' };
  },
};
