// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Tactical Map Marker Builders
// Adds friendly, enemy, aircraft, and FSCM layers to a Leaflet map.
// ═══════════════════════════════════════════════════════════════

import L from 'leaflet';
import type {
  AircraftEntity, EnemyTarget, FriendlyUnit, ActiveFSCM, GridPosition, OrdnanceLoadout,
} from '../../shared/types';
import type { SessionData } from '../session-types';
import { friendlyInfantryIcon, friendlyJtacIcon, enemyIcon, aircraftIcon } from './map-icons';

const CFL_COLOR = '#3b82f6';

export function addEntityMarkers(map: L.Map, session: SessionData): void {
  for (const friendly of session.scenario.friendlyForces ?? []) {
    addFriendlyMarker(map, friendly, session.jtacCallsign);
  }
  for (const enemy of session.scenario.enemyTargets ?? []) {
    addEnemyMarker(map, enemy);
  }
  addAircraftMarker(map, session.aircraft);
}

export function addFscmOverlays(map: L.Map, fscms: ActiveFSCM[] | undefined): void {
  if (!fscms) return;
  for (const fscm of fscms) {
    addFscmLayer(map, fscm);
  }
}

// ── Friendly markers ──

function addFriendlyMarker(map: L.Map, unit: FriendlyUnit, jtacCallsign: string): void {
  const ll = toLatLng(unit.position);
  if (!ll) return;
  const isJtac = unit.callsign === jtacCallsign;
  const icon = isJtac ? friendlyJtacIcon(unit.callsign) : friendlyInfantryIcon(unit.callsign);
  L.marker(ll, { icon }).addTo(map).bindPopup(buildFriendlyPopup(unit));
}

function buildFriendlyPopup(unit: FriendlyUnit): string {
  return `
    <div style="font-family:monospace;min-width:180px">
      <div style="font-weight:bold;color:#4472C4">${unit.callsign}</div>
      <div style="color:#444">${unit.type}</div>
      <hr style="border:0;border-top:1px solid #ccc;margin:4px 0">
      <div><b>Grid:</b> ${unit.position.mgrs}</div>
      <div><b>Marking:</b> ${unit.marking}</div>
      <div><b>Status:</b> ${unit.status}</div>
    </div>
  `;
}

// ── Enemy markers ──

function addEnemyMarker(map: L.Map, enemy: EnemyTarget): void {
  const ll = toLatLng(enemy.position);
  if (!ll) return;
  const typeLabel = inferEnemyTypeCode(enemy.type);
  L.marker(ll, { icon: enemyIcon(typeLabel, enemy.targetNumber) }).addTo(map).bindPopup(buildEnemyPopup(enemy));
}

function inferEnemyTypeCode(type: string): string {
  const lower = type.toLowerCase();
  if (lower.includes('infantry') || lower.includes('dismount')) return 'DIS';
  if (lower.includes('tank') || lower.includes('t-')) return 'ARM';
  if (lower.includes('technical') || lower.includes('truck')) return 'VEH';
  if (lower.includes('artillery') || lower.includes('mortar')) return 'ART';
  if (lower.includes('air') || lower.includes('zsu')) return 'AAA';
  return 'TGT';
}

function buildEnemyPopup(enemy: EnemyTarget): string {
  return `
    <div style="font-family:monospace;min-width:200px">
      <div style="font-weight:bold;color:#FF0000">${enemy.targetNumber}</div>
      <div style="color:#444">${enemy.type}</div>
      <hr style="border:0;border-top:1px solid #ccc;margin:4px 0">
      <div><b>Grid:</b> ${enemy.position.mgrs}</div>
      <div><b>Elev:</b> ${enemy.elevation_ft} ft MSL</div>
      <div><b>Size:</b> ${enemy.size}</div>
      <div><b>Activity:</b> ${enemy.activity}</div>
      <div><b>Protection:</b> ${enemy.protection}</div>
      <div style="margin-top:4px;font-style:italic">${enemy.description}</div>
    </div>
  `;
}

// ── Aircraft marker ──

function addAircraftMarker(map: L.Map, ac: AircraftEntity): void {
  const ll = toLatLng(ac.position);
  if (!ll) return;
  L.marker(ll, { icon: aircraftIcon(ac.callsign, ac.heading_deg) }).addTo(map).bindPopup(buildAircraftPopup(ac));
}

function buildAircraftPopup(ac: AircraftEntity): string {
  return `
    <div style="font-family:monospace;min-width:200px">
      <div style="font-weight:bold;color:#00B050">${ac.callsign}</div>
      <div style="color:#444">${ac.platform} (${ac.numAircraft})</div>
      <hr style="border:0;border-top:1px solid #ccc;margin:4px 0">
      <div><b>Grid:</b> ${ac.position.mgrs}</div>
      <div><b>Alt:</b> ${ac.altitude_ft} ft</div>
      <div><b>Hdg:</b> ${ac.heading_deg}°</div>
      <div><b>Spd:</b> ${ac.speed_ktas} kt</div>
      <div><b>Fuel:</b> ${ac.fuel_lbs} lbs</div>
      <div><b>Ord:</b> ${formatOrdnanceShort(ac.ordnance)}</div>
    </div>
  `;
}

function formatOrdnanceShort(ord: OrdnanceLoadout[]): string {
  if (!ord || ord.length === 0) return 'WINCHESTER';
  return ord.filter(o => o.status !== 'expended').map(o => `${o.quantity}x ${o.weaponId}`).join(', ');
}

// ── FSCM overlays ──

function addFscmLayer(map: L.Map, fscm: ActiveFSCM): void {
  const points = (fscm.geometry.coordinates ?? [])
    .map(toLatLng)
    .filter((p): p is L.LatLngTuple => p !== null);
  if (points.length < 2) return;

  if (fscm.type === 'CFL' || fscm.geometry.type === 'line') {
    L.polyline(points, { color: CFL_COLOR, weight: 3, dashArray: '8,6' }).addTo(map)
      .bindPopup(`<b>${fscm.type}: ${fscm.name}</b><br>${fscm.restrictions ?? ''}`);
  }
}

function toLatLng(pos: GridPosition | undefined): L.LatLngTuple | null {
  if (!pos || pos.lat == null || pos.lon == null) return null;
  return [pos.lat, pos.lon];
}
