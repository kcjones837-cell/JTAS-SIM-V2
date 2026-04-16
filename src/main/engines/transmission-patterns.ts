// ═══════════════════════════════════════════════════════════════
// Transmission Patterns
// Shared regex primitives used by the doctrine evaluator and
// step validators. Keep these tight — small, well-named groups.
// ═══════════════════════════════════════════════════════════════

export const PATTERN_IN_HOT = /\bin\s+hot\b/i;
export const PATTERN_IN_CALL = /\b(?:^|\W)IN\b(?!\s*hot)(?:\s+from\s+(?:north|south|east|west|the))?/i;
export const PATTERN_CLEARED_HOT = /\bcleared\s+hot\b/i;
export const PATTERN_CLEARED_TO_ENGAGE = /\bcleared\s+to\s+(?:engage|fire)\b/i;
export const PATTERN_ABORT = /\babort\b/i;
export const PATTERN_CONTINUE_DRY = /\bcontinue\s+dry\b/i;

export const PATTERN_WEAPON_AWAY = /\b(?:\d+\s+away|weapon\s+away|pickle|bombs?\s+away)\b/i;
export const PATTERN_BOMB_RELEASE = /\b(?:\d+\s+away|weapon\s+away|bombs?\s+away|pickle)\b/i;
export const PATTERN_RIFLE_CALL = /\brifle\b/i;
export const PATTERN_GUNS_CALL = /\bguns\s+guns\s+guns\b|\bguns\b/i;

export const PATTERN_BOMB_KEYWORDS = /\b(?:GBU|JDAM|LGB|MK-?8[24]|SDB)\b/i;
export const PATTERN_DANGER_CLOSE = /\bdanger\s+close\b/i;
export const PATTERN_NINE_LINE = /\b(?:9.?line|nine.?line|line\s*[1-9])\b/i;

export const PATTERN_CORRELATION = /\b(?:tally|captured|contact|spot)\b/i;
export const PATTERN_BDA = /\bBDA\b|\bbattle\s+damage\b|\bSALTR\b/i;
export const PATTERN_GOOD_EFFECTS = /\bgood\s+effects\b/i;

export function detectClearedHot(jtacMsg: string): boolean {
  return PATTERN_CLEARED_HOT.test(jtacMsg) || PATTERN_CLEARED_TO_ENGAGE.test(jtacMsg);
}

export function detectDangerCloseDeclaration(jtacMsg: string): boolean {
  return PATTERN_DANGER_CLOSE.test(jtacMsg);
}

export function detectCorrelation(pilotMsg: string): boolean {
  return PATTERN_CORRELATION.test(pilotMsg);
}

export function detectWeaponRelease(pilotMsg: string): boolean {
  return PATTERN_WEAPON_AWAY.test(pilotMsg)
    || PATTERN_RIFLE_CALL.test(pilotMsg)
    || PATTERN_GUNS_CALL.test(pilotMsg);
}

export function detectInCall(pilotMsg: string): boolean {
  return PATTERN_IN_CALL.test(pilotMsg);
}
