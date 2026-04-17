// ═══════════════════════════════════════════════════════════════
// Danger Close — pure distance check
// No imports except engine types and mgrs-utils
// ═══════════════════════════════════════════════════════════════

import type { Position, FriendlyInfo } from './types';
import { positionsDistanceMeters } from './mgrs-utils';

const DANGER_CLOSE_MSD_M = 600;

export function isDangerClose(
  targetPosition: Position,
  friendlies: FriendlyInfo[]
): boolean {
  for (const f of friendlies) {
    const d = positionsDistanceMeters(f.position, targetPosition);
    if (d !== null && d < DANGER_CLOSE_MSD_M) return true;
  }
  return false;
}

export function nearestFriendlyDistanceM(
  targetPosition: Position,
  friendlies: FriendlyInfo[]
): number | null {
  let best: number | null = null;
  for (const f of friendlies) {
    const d = positionsDistanceMeters(f.position, targetPosition);
    if (d === null) continue;
    if (best === null || d < best) best = d;
  }
  return best;
}

export { DANGER_CLOSE_MSD_M };
