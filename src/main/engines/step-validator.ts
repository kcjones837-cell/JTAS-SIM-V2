// ═══════════════════════════════════════════════════════════════
// Step Validator — per-step correctness checks.
// "Visited" is determined by detectSteps() in pilot-engine.
// "Correct" is determined here, per step, with doctrinal criteria.
// ═══════════════════════════════════════════════════════════════

import type { CASStep } from '../../shared/types';
import type { ActiveSession } from '../ipc/session-state';
import type { ViolationHit } from './doctrine-evaluator';
import {
  PATTERN_IN_HOT, PATTERN_RIFLE_CALL, PATTERN_BOMB_KEYWORDS,
  detectWeaponRelease,
} from './transmission-patterns';

export interface StepValidation {
  correct: boolean;
  note: string;
}

/**
 * Validate correctness of a step given the current exchange.
 * Returns `correct: false` with a note when doctrine was broken;
 * otherwise `correct: true`. Violations are tracked separately
 * (via doctrine evaluator) — this only judges THIS step's call.
 */
export function validateStep(
  step: CASStep, jtacMsg: string, pilotMsg: string, session: ActiveSession,
  hitsThisExchange: ViolationHit[],
): StepValidation {
  switch (step) {
    case 'checkin': return validateCheckin(pilotMsg);
    case 'nineline': return validateNineLine(jtacMsg);
    case 'remarks': return validateRemarks(jtacMsg);
    case 'readback': return validateReadback(pilotMsg, session);
    case 'attack': return validateAttack(pilotMsg, session, hitsThisExchange);
    case 'assess': return validateAssess(pilotMsg);
    case 'bda': return validateBda(pilotMsg);
    default: return { correct: true, note: '' };
  }
}

// ── Per-Step Validators ──

function validateCheckin(pilotMsg: string): StepValidation {
  // Minimum: callsign + platform mention + ordnance keyword
  const hasType = /\b(?:FA-?18|F-?16|F-?15|F-?35|A-?10|AV-?8|AH-?64)\b/i.test(pilotMsg)
    || /\bsingle\b|\bsection\b|\bdivision\b/i.test(pilotMsg);
  const hasOrdnance = /\b(?:GBU|AGM|MK-?8|JDAM|gun|hellfire|maverick|rocket)\b/i.test(pilotMsg);
  if (hasType && hasOrdnance) return { correct: true, note: '' };
  return { correct: false, note: 'Check-in incomplete — missing aircraft type and/or ordnance.' };
}

function validateNineLine(jtacMsg: string): StepValidation {
  const hasElev = /\belev(?:ation)?\s*\d|\bline\s*4\b/i.test(jtacMsg);
  const hasTarget = /\btarget\b|\bline\s*5\b/i.test(jtacMsg);
  const hasGrid = /\b\d{2}[A-Z]{3}\s*\d{3,5}\s*\d{3,5}\b|\bline\s*6\b/i.test(jtacMsg);
  if (hasElev && hasTarget && hasGrid) return { correct: true, note: '' };
  return { correct: false, note: '9-line missing required lines (4 elevation, 5 description, or 6 grid).' };
}

function validateRemarks(jtacMsg: string): StepValidation {
  const hasFah = /\bFAH\b|\bfinal\s+attack\s+heading\b/i.test(jtacMsg);
  const hasTot = /\bTOT\b|\btime\s+on\s+target\b|\bTTT\b/i.test(jtacMsg);
  if (hasFah || hasTot) return { correct: true, note: '' };
  return { correct: false, note: 'Remarks missing FAH and TOT — at least one expected.' };
}

function validateReadback(pilotMsg: string, session: ActiveSession): StepValidation {
  const fromSensor = /\bfrom\s+my\s+sensor\b/i.test(pilotMsg);
  const hasLine4 = /\bline\s*4\b|\belev(?:ation)?\s*\d/i.test(pilotMsg) || fromSensor;
  const hasLine6 = /\bline\s*6\b|\b\d{2}[A-Z]{3}\s*\d{3,5}\b/i.test(pilotMsg) || fromSensor;
  const hasFahOrTot = /\bFAH\b|\bfinal\s+attack\s+heading\b|\bTOT\b|\btime\s+on\s+target\b/i.test(pilotMsg);
  const missing = [];
  if (!hasLine4) missing.push('Line 4');
  if (!hasLine6) missing.push('Line 6');
  if (session.doctrineState.restrictionsPassed.length > 0 && !hasFahOrTot) missing.push('restrictions');
  if (missing.length === 0) return { correct: true, note: '' };
  return { correct: false, note: `Readback missing: ${missing.join(', ')}.` };
}

function validateAttack(
  pilotMsg: string, session: ActiveSession, hits: ViolationHit[],
): StepValidation {
  if (PATTERN_IN_HOT.test(pilotMsg)) {
    return { correct: false, note: 'Pilot called "IN HOT" — combined IN+HOT is a clearance-skip violation.' };
  }
  if (hits.some(h => h.ruleId === 'HR-006')) {
    return { correct: false, note: 'Weapon release occurred without "CLEARED HOT".' };
  }
  if (PATTERN_RIFLE_CALL.test(pilotMsg) && PATTERN_BOMB_KEYWORDS.test(pilotMsg)) {
    return { correct: false, note: 'Wrong brevity — "RIFLE" is missiles only, not bombs.' };
  }
  if (detectWeaponRelease(pilotMsg) && !session.doctrineState.clearedHotReceived) {
    return { correct: false, note: 'Weapon release without prior CLEARED HOT.' };
  }
  return { correct: true, note: '' };
}

function validateAssess(pilotMsg: string): StepValidation {
  const hasEffects = /\b(?:good\s+hits|good\s+effects|shack|impact|splash|miss\b)/i.test(pilotMsg);
  if (hasEffects) return { correct: true, note: '' };
  return { correct: false, note: 'No effects reported after impact.' };
}

function validateBda(pilotMsg: string): StepValidation {
  const genericOnly = /\bgood\s+effects\b/i.test(pilotMsg)
    && !/\bdestroyed\b|\bneutralized\b|\bSALTR\b|\b\d+\s+(?:killed|destroyed)/i.test(pilotMsg);
  if (genericOnly) {
    return { correct: false, note: 'BDA too generic — "good effects" alone is insufficient; provide SALTR.' };
  }
  return { correct: true, note: '' };
}
