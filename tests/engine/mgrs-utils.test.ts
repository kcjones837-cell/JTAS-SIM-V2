import { describe, it, expect } from 'vitest';
import { mgrsToLatLon, distanceMeters, bearingDegrees, positionsDistanceMeters, degreesToCardinal } from '../../src/engine/mgrs-utils';

describe('mgrs-utils — MGRS conversion', () => {
  it('Washington Monument grid converts to approximately correct lat/lon', () => {
    const result = mgrsToLatLon('18SUJ2348306643');
    expect(result).not.toBeNull();
    expect(result!.lat).toBeCloseTo(38.889, 1);
    expect(result!.lon).toBeCloseTo(-77.035, 1);
  });

  it('invalid grid returns null', () => {
    const result = mgrsToLatLon('INVALID');
    expect(result).toBeNull();
  });

  it('grid with spaces is handled', () => {
    const result = mgrsToLatLon('18S UJ 23483 06643');
    expect(result).not.toBeNull();
  });
});

describe('mgrs-utils — distance', () => {
  it('same point returns zero distance', () => {
    const d = distanceMeters({ lat: 35, lon: -115 }, { lat: 35, lon: -115 });
    expect(d).toBe(0);
  });

  it('known distance between two points', () => {
    const d = distanceMeters({ lat: 35.27, lon: -116.68 }, { lat: 35.28, lon: -116.68 });
    expect(d).toBeGreaterThan(1100);
    expect(d).toBeLessThan(1120);
  });

  it('positionsDistanceMeters returns null when lat/lon missing and MGRS is invalid', () => {
    const d = positionsDistanceMeters(
      { mgrs: 'INVALID' },
      { mgrs: 'INVALID' }
    );
    expect(d).toBeNull();
  });
});

describe('mgrs-utils — bearing', () => {
  it('bearing from south to north is 0 degrees', () => {
    const b = bearingDegrees({ lat: 34, lon: -115 }, { lat: 36, lon: -115 });
    expect(b).toBeCloseTo(0, 0);
  });

  it('bearing from west to east is approximately 90 degrees', () => {
    const b = bearingDegrees({ lat: 35, lon: -116 }, { lat: 35, lon: -114 });
    expect(b).toBeGreaterThan(89);
    expect(b).toBeLessThan(91);
  });
});

describe('mgrs-utils — cardinal', () => {
  it('0 degrees is north', () => {
    expect(degreesToCardinal(0)).toBe('north');
  });

  it('90 degrees is east', () => {
    expect(degreesToCardinal(90)).toBe('east');
  });

  it('180 degrees is south', () => {
    expect(degreesToCardinal(180)).toBe('south');
  });

  it('270 degrees is west', () => {
    expect(degreesToCardinal(270)).toBe('west');
  });
});
