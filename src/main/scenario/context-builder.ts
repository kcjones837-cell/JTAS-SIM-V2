// ═══════════════════════════════════════════════════════════════
// Scenario Context Builder
// Hydrates all entity positions with lat/lon and composes the
// tactical-picture object handed to the pilot LLM + doctrine engine.
// ═══════════════════════════════════════════════════════════════

import type {
  Scenario, FriendlyUnit, EnemyTarget, ActiveFSCM, GridPosition,
} from '../../shared/types';
import {
  ensureLatLon, positionsDistanceMeters, bearingDegrees,
} from '../../engine/mgrs-utils';

export interface ScenarioContextFriendly {
  id: string;
  callsign: string;
  type: string;
  position: GridPosition;
  marking: string;
  distanceToTargetM?: number;
  cardinalFromTarget?: string;
}

export interface ScenarioContextEnemy {
  id: string;
  targetNumber: string;
  type: string;
  description: string;
  position: GridPosition;
  elevation_ft: number;
}

export interface ScenarioContextFSCM {
  name: string;
  type: string;
  restrictions?: string;
}

export interface ScenarioContextCP {
  id: string;
  type: string;
  name: string;
}

export interface ScenarioContext {
  friendlies: ScenarioContextFriendly[];
  enemies: ScenarioContextEnemy[];
  fscms: ScenarioContextFSCM[];
  controlPoints: ScenarioContextCP[];
  jtacPosition?: GridPosition;
  primaryTargetPosition?: GridPosition;
}

/**
 * Walk the scenario and populate lat/lon on every entity position
 * that has an MGRS grid but no coordinates. Returns a hydrated copy.
 */
export function hydrateScenarioPositions(scenario: Scenario): Scenario {
  return {
    ...scenario,
    friendlyForces: scenario.friendlyForces.map(f => ({ ...f, position: ensureLatLon(f.position) })),
    enemyTargets: scenario.enemyTargets.map(e => ({ ...e, position: ensureLatLon(e.position) })),
    aircraft: scenario.aircraft.map(a => ({ ...a, position: ensureLatLon(a.position) })),
    firingUnits: scenario.firingUnits.map(u => ({ ...u, position: ensureLatLon(u.position) })),
    fscms: scenario.fscms.map(hydrateFscm),
  };
}

function hydrateFscm(fscm: ActiveFSCM): ActiveFSCM {
  return {
    ...fscm,
    geometry: {
      ...fscm.geometry,
      coordinates: fscm.geometry.coordinates.map(ensureLatLon),
    },
  };
}

function toContextFriendly(f: FriendlyUnit, target?: GridPosition): ScenarioContextFriendly {
  const dist = target ? positionsDistanceMeters(f.position, target) ?? undefined : undefined;
  const cardinal = computeCardinalFromTarget(f.position, target) ?? undefined;
  return {
    id: f.id,
    callsign: f.callsign,
    type: f.type,
    position: f.position,
    marking: f.marking,
    distanceToTargetM: dist,
    cardinalFromTarget: cardinal,
  };
}

function computeCardinalFromTarget(friendly: GridPosition, target?: GridPosition): string | null {
  if (!target || target.lat == null || target.lon == null) return null;
  if (friendly.lat == null || friendly.lon == null) return null;
  const brg = bearingDegrees(
    { lat: target.lat, lon: target.lon },
    { lat: friendly.lat, lon: friendly.lon },
  );
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(((brg % 360) + 360) % 360 / 45) % 8];
}

function toContextEnemy(e: EnemyTarget): ScenarioContextEnemy {
  return {
    id: e.id,
    targetNumber: e.targetNumber,
    type: e.type,
    description: e.description,
    position: e.position,
    elevation_ft: e.elevation_ft,
  };
}

function toContextFscm(f: ActiveFSCM): ScenarioContextFSCM {
  return { name: f.name, type: f.type, restrictions: f.restrictions };
}

/**
 * Build the pilot-facing tactical picture from a hydrated scenario.
 * The primary target is enemyTargets[0]; distance/bearing are computed
 * from there so the pilot prompt can render a coherent CAS scene.
 */
export function buildScenarioContext(scenario: Scenario): ScenarioContext {
  const primaryTarget = scenario.enemyTargets[0]?.position;
  return {
    friendlies: scenario.friendlyForces.map(f => toContextFriendly(f, primaryTarget)),
    enemies: scenario.enemyTargets.map(toContextEnemy),
    fscms: scenario.fscms.map(toContextFscm),
    controlPoints: [],
    jtacPosition: scenario.friendlyForces[0]?.position,
    primaryTargetPosition: primaryTarget,
  };
}
