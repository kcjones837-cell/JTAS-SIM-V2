// ═══════════════════════════════════════════════════════════════
// MGRS Utilities
// MGRS ↔ lat/lon conversion, Haversine distance, bearings.
// Backed by the `mgrs` npm package for the coordinate math.
// ═══════════════════════════════════════════════════════════════

import { toPoint } from 'mgrs';
import type { GridPosition } from './types';

export interface LatLon {
  lat: number;
  lon: number;
}

const EARTH_RADIUS_M = 6371000;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function mgrsToLatLon(mgrs: string): LatLon {
  const normalized = mgrs.replace(/\s+/g, '').toUpperCase();
  const [lon, lat] = toPoint(normalized);
  return { lat, lon };
}

export function distanceMeters(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLon = (b.lon - a.lon) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function bearingDegrees(from: LatLon, to: LatLon): number {
  const lat1 = from.lat * DEG_TO_RAD;
  const lat2 = to.lat * DEG_TO_RAD;
  const dLon = (to.lon - from.lon) * DEG_TO_RAD;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const brg = Math.atan2(y, x) * RAD_TO_DEG;
  return (brg + 360) % 360;
}

export function bearingCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}

/**
 * Ensure a GridPosition has lat/lon populated.
 * If lat/lon are already present they are kept; otherwise derived from MGRS.
 * Returns a new object — does not mutate the input.
 */
export function ensureLatLon(pos: GridPosition): GridPosition {
  if (pos.lat != null && pos.lon != null) return pos;
  if (!pos.mgrs) return pos;
  try {
    const { lat, lon } = mgrsToLatLon(pos.mgrs);
    return { ...pos, lat, lon };
  } catch {
    return pos;
  }
}

export function positionsDistanceMeters(a: GridPosition, b: GridPosition): number | null {
  if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) return null;
  return distanceMeters({ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon });
}
