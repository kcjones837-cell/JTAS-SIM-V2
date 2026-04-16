// ═══════════════════════════════════════════════════════════════
// Rule Evaluators — pattern/state-based doctrine checks.
// Each function inspects a transmission pair + session state and
// appends any violations it detects to the supplied hits array.
// ═══════════════════════════════════════════════════════════════

import type { CASStep } from '../../shared/types';
import type { ActiveSession } from '../ipc/session-state';
import type { ViolationHit } from './doctrine-evaluator';
import {
  PATTERN_IN_HOT, PATTERN_BOMB_KEYWORDS, PATTERN_RIFLE_CALL, PATTERN_GUNS_CALL,
  PATTERN_NINE_LINE, detectWeaponRelease, detectInCall,
} from './transmission-patterns';

function pushHit(hits: ViolationHit[], ruleId: string, ruleName: string,
  description: string, casStep: CASStep, severity: 'hard' | 'soft' = 'hard'): void {
  if (hits.some(h => h.ruleId === ruleId)) return;
  hits.push({ ruleId, ruleName, severity, description, casStep });
}

/**
 * "IN HOT" combined call — pilot skipped the clearance request step.
 * Fires HR-006 because releasing on "IN HOT" presumes clearance.
 */
export function evalInHotCombined(pilotMsg: string, _session: ActiveSession, hits: ViolationHit[]): void {
  if (!PATTERN_IN_HOT.test(pilotMsg)) return;
  pushHit(hits, 'HR-006', 'IN HOT combined call',
    'Pilot combined "IN" and "HOT" — must call "IN" and wait for JTAC "CLEARED HOT".',
    'attack');
}

/**
 * Weapon release before "CLEARED HOT" was ever received → HR-006.
 */
export function evalReleaseWithoutClearance(pilotMsg: string, session: ActiveSession, hits: ViolationHit[]): void {
  if (!detectWeaponRelease(pilotMsg)) return;
  session.doctrineState.weaponReleased = true;
  if (session.doctrineState.clearedHotReceived) return;
  pushHit(hits, 'HR-006', 'Release without CLEARED HOT',
    'Pilot released ordnance before JTAC issued "CLEARED HOT" — hard violation of Type 1/2 clearance requirement.',
    'attack');
}

/**
 * Wrong brevity: "RIFLE" called for a bomb (RIFLE is missiles only).
 * Also flags missile-specific brevity used for non-missile release.
 */
export function evalWrongWeaponBrevity(pilotMsg: string, _session: ActiveSession, hits: ViolationHit[]): void {
  const hasRifle = PATTERN_RIFLE_CALL.test(pilotMsg);
  const mentionsBomb = PATTERN_BOMB_KEYWORDS.test(pilotMsg);
  if (hasRifle && mentionsBomb) {
    pushHit(hits, 'HR-006-BREVITY', 'Wrong weapon brevity',
      'Pilot called "RIFLE" for a bomb — RIFLE is reserved for guided missiles (AGM-65, AGM-114, AGM-88). Correct call is "[N] away".',
      'attack');
    return;
  }
  // "GUNS" called without strafe context is noted only if bomb keywords also present.
  if (PATTERN_GUNS_CALL.test(pilotMsg) && mentionsBomb) {
    pushHit(hits, 'HR-006-BREVITY', 'Wrong weapon brevity',
      'Pilot called "GUNS" alongside bomb reference — GUNS is strafe-only.',
      'attack');
  }
}

/**
 * Danger close scenario but JTAC never declared DANGER CLOSE in remarks.
 * Fires after a 9-line is passed without the declaration.
 */
export function evalMissingDangerClose(
  jtacMsg: string, session: ActiveSession, isDangerCloseScenario: boolean, hits: ViolationHit[],
): void {
  if (!isDangerCloseScenario) return;
  if (!PATTERN_NINE_LINE.test(jtacMsg)) return;
  if (session.doctrineState.dangerCloseDeclared) return;
  pushHit(hits, 'HR-003', 'Missing danger close declaration',
    'Friendlies are within minimum safe distance but JTAC did not declare "DANGER CLOSE" with GFC initials.',
    'remarks');
}

/**
 * Pilot called "IN" without any prior correlation (TALLY/CAPTURED/CONTACT/SPOT).
 * Fires HR-008-family (target correlation required).
 */
export function evalCorrelationBeforeAttack(
  pilotMsg: string, session: ActiveSession, hits: ViolationHit[],
): void {
  if (!detectInCall(pilotMsg)) return;
  if (session.doctrineState.correlationCalled) return;
  pushHit(hits, 'HR-008', 'IN call without correlation',
    'Pilot called "IN" before achieving correlation (TALLY/CAPTURED/CONTACT/SPOT).',
    'correlate');
}
