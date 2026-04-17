// ═══════════════════════════════════════════════════════════════
// MGRS Utilities — coordinate conversion and distance math
// Only external dependency: 'mgrs' npm package
// ═══════════════════════════════════════════════════════════════

import * as mgrs from 'mgrs';
import type { Position } from './types';

export function mgrsToLatLon(grid: string): { lat: number; lon: number } | null {
  try {
    const cleaned = grid.replace(/\s+/g, '').toUpperCase();
    const [lon, lat] = mgrs.toPoint(cleaned);
    return { lat, lon };
  } catch {
    return null;
  }
}

export function ensureLatLon(pos: Position): Position {
  if (pos.lat != null && pos.lon != null) return pos;
  const result = mgrsToLatLon(pos.mgrs);
  if (!result) return pos;
  return { ...pos, lat: result.lat, lon: result.lon };
}

export function distanceMeters(
  pos1: { lat: number; lon: number },
  pos2: { lat: number; lon: number }
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(pos2.lat - pos1.lat);
  const dLon = toRad(pos2.lon - pos1.lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(pos1.lat)) * Math.cos(toRad(pos2.lat)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function bearingDegrees(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number }
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLon = toRad(to.lon - from.lon);
  const y = Math.sin(dLon) * Math.cos(toRad(to.lat));
  const x =
    Math.cos(toRad(from.lat)) * Math.sin(toRad(to.lat)) -
    Math.sin(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function positionsDistanceMeters(a: Position, b: Position): number | null {
  const pa = ensureLatLon(a);
  const pb = ensureLatLon(b);
  if (pa.lat == null || pa.lon == null || pb.lat == null || pb.lon == null) return null;
  return distanceMeters(
    { lat: pa.lat, lon: pa.lon },
    { lat: pb.lat, lon: pb.lon }
  );
}

export function degreesToCardinal(deg: number): string {
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}
