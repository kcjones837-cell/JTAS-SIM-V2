// ═══════════════════════════════════════════════════════════════
// Doctrine Evaluator — evaluates transmissions against rules
// PURE COMPUTATION. Takes data as parameters, returns results.
// No database imports. No LLM imports. No Electron imports.
// ═══════════════════════════════════════════════════════════════

import type { CASStepId, DoctrineRule, DoctrineState, ViolationHit } from './types';

// ── Transmission Patterns ──

const PATTERN_IN_HOT = /\bin\s+hot\b/i;
const PATTERN_IN_CALL = /\b(?:^|\W)IN\b(?!\s*hot)(?:\s+from\s+(?:north|south|east|west|the))?/i;
const PATTERN_CLEARED_HOT = /\bcleared\s+hot\b/i;
const PATTERN_CLEARED_TO_ENGAGE = /\bcleared\s+to\s+(?:engage|fire)\b/i;
const PATTERN_WEAPON_RELEASE = /\b(\d+\s+away|guns\s+guns|pickle|rifle|shack)\b/i;
const PATTERN_RIFLE = /\brifle\b/i;
const PATTERN_BOMB_WEAPON = /\b(GBU|Mk-?\d|SDB|JDAM|LGB|bomb)\b/i;
const PATTERN_CORRELATION = /\b(tally|captured|spot|contact)\b/i;
const PATTERN_DANGER_CLOSE_DECL = /\bdanger\s+close\b/i;
const PATTERN_NINELINE = /\b(9.?line|line\s*[1-9]|elev(ation)?\s+\d)/i;

// ── State Update (mutates DoctrineState) ──

export function updateDoctrineState(
  jtacMsg: string,
  pilotMsg: string,
  state: DoctrineState
): void {
  if (PATTERN_CLEARED_HOT.test(jtacMsg) || PATTERN_CLEARED_TO_ENGAGE.test(jtacMsg)) {
    state.clearedHotReceived = true;
  }
  if (PATTERN_DANGER_CLOSE_DECL.test(jtacMsg)) {
    state.dangerCloseDeclared = true;
  }
  if (PATTERN_CORRELATION.test(pilotMsg)) {
    state.correlationCalled = true;
  }
  if (PATTERN_NINELINE.test(jtacMsg)) {
    state.nineLinePassed = true;
  }
  if (PATTERN_WEAPON_RELEASE.test(pilotMsg)) {
    state.weaponReleased = true;
  }
}

// ── Per-Transmission Evaluation ──

export function evaluateTransmission(
  jtacMsg: string,
  pilotMsg: string,
  rules: DoctrineRule[],
  state: DoctrineState,
  isDangerCloseScenario: boolean
): ViolationHit[] {
  const hits: ViolationHit[] = [];
  const rulesById = new Map(rules.map(r => [r.id, r]));

  // HR-006: "IN HOT" — pilot combined IN with clearance
  if (PATTERN_IN_HOT.test(pilotMsg)) {
    hits.push(buildHit(rulesById, 'HR-006', 'attack',
      'Pilot called "IN HOT" — "IN" is the request, "HOT" is the JTAC\'s clearance. These must be separate.'));
  }

  // HR-006: Weapon release without CLEARED HOT
  if (PATTERN_WEAPON_RELEASE.test(pilotMsg) && !state.clearedHotReceived) {
    hits.push(buildHit(rulesById, 'HR-006', 'attack',
      'Pilot released weapon without receiving CLEARED HOT from JTAC.'));
  }

  // HR-006-BREVITY: RIFLE used for a bomb
  if (PATTERN_RIFLE.test(pilotMsg) && PATTERN_BOMB_WEAPON.test(pilotMsg)) {
    hits.push(buildHit(rulesById, 'HR-006', 'attack',
      'Pilot used "RIFLE" for a bomb — RIFLE is only for guided missiles (Maverick, Hellfire, HARM). Use "[N] away" for bombs.'));
  }

  // HR-008: IN call without prior correlation
  if ((PATTERN_IN_CALL.test(pilotMsg) || PATTERN_IN_HOT.test(pilotMsg)) && !state.correlationCalled) {
    hits.push(buildHit(rulesById, 'HR-008', 'attack',
      'Pilot called IN without prior target correlation (TALLY/CAPTURED/SPOT).'));
  }

  // HR-003: Danger close not declared when friendlies within 600m
  if (isDangerCloseScenario && state.nineLinePassed && !state.dangerCloseDeclared) {
    if (PATTERN_WEAPON_RELEASE.test(pilotMsg)) {
      hits.push(buildHit(rulesById, 'HR-003', 'remarks',
        'Weapon released in danger close scenario without danger close declaration.'));
    }
  }

  return hits;
}

// ── Post-Session Evaluation ──

export function evaluateSession(
  rules: DoctrineRule[],
  state: DoctrineState,
  transcript: string
): ViolationHit[] {
  const hits: ViolationHit[] = [];
  const rulesById = new Map(rules.map(r => [r.id, r]));

  // HR-001: Readback completeness
  if (state.nineLinePassed) {
    const hasLine4Read = /\bline\s*4\b/i.test(transcript) || /\bfrom\s+my\s+sensor\b/i.test(transcript);
    const hasLine6Read = /\bline\s*6\b/i.test(transcript) || /\bfrom\s+my\s+sensor\b/i.test(transcript);
    if (!hasLine4Read || !hasLine6Read) {
      hits.push(buildHit(rulesById, 'HR-001', 'readback',
        'Pilot did not read back Line 4 and/or Line 6 after 9-line.'));
    }
  }

  // TODO: Add remaining post-session rules as needed
  // HR-002 through HR-010, SR-001 through SR-024
  // Architecture is in place — add evaluation functions here.

  return hits;
}

// ── Helpers ──

function buildHit(
  rulesById: Map<string, DoctrineRule>,
  ruleId: string,
  casStep: CASStepId,
  description: string
): ViolationHit {
  const rule = rulesById.get(ruleId);
  return {
    ruleId,
    ruleName: rule?.name ?? ruleId,
    severity: rule?.severity ?? 'hard',
    description,
    reference: rule?.reference,
    casStep,
  };
}
