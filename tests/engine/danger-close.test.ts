import { describe, it, expect } from 'vitest';
import { isDangerClose, nearestFriendlyDistanceM, DANGER_CLOSE_MSD_M } from '../../src/engine/danger-close';
import type { FriendlyInfo, Position } from '../../src/engine/types';

describe('danger-close', () => {
  const target: Position = { mgrs: '11SNA1560039200', lat: 35.27, lon: -116.68 };

  it('threshold is 600m', () => {
    expect(DANGER_CLOSE_MSD_M).toBe(600);
  });

  it('no friendlies returns not danger close', () => {
    expect(isDangerClose(target, [])).toBe(false);
  });

  it('friendly far away returns not danger close', () => {
    const friendlies: FriendlyInfo[] = [
      { callsign: 'ALPHA', type: 'infantry', position: { mgrs: '11SNA2000040000', lat: 35.30, lon: -116.65 }, marking: 'VS-17' },
    ];
    expect(isDangerClose(target, friendlies)).toBe(false);
  });

  it('friendly within 600m returns danger close', () => {
    const friendlies: FriendlyInfo[] = [
      { callsign: 'RAIDER', type: 'JTAC', position: { mgrs: '11SNA1560039150', lat: 35.2705, lon: -116.6800 }, marking: 'VS-17' },
    ];
    expect(isDangerClose(target, friendlies)).toBe(true);
  });

  it('nearestFriendlyDistanceM returns closest friendly distance', () => {
    const friendlies: FriendlyInfo[] = [
      { callsign: 'ALPHA', type: 'infantry', position: { lat: 35.30, lon: -116.65, mgrs: '' }, marking: '' },
      { callsign: 'RAIDER', type: 'JTAC', position: { lat: 35.2705, lon: -116.6800, mgrs: '' }, marking: '' },
    ];
    const d = nearestFriendlyDistanceM(target, friendlies);
    expect(d).not.toBeNull();
    expect(d!).toBeLessThan(600);
  });
});
