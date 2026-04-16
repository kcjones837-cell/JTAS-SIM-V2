// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Military Map Icons
// NATO MIL-STD-2525 inspired SVG DivIcons for Leaflet markers.
// ═══════════════════════════════════════════════════════════════

import L from 'leaflet';

export const COLORS = {
  friendly: '#4472C4',
  enemy:    '#FF0000',
  aircraft: '#00B050',
  control:  '#FFC000',
} as const;

// Whole-pixel values to avoid sub-pixel blur
const ICON_SIZE: L.PointTuple = [80, 50];
const ICON_ANCHOR: L.PointTuple = [40, 25];

// ── Friendly: blue rectangle with X (NATO infantry symbol) ──

export function friendlyInfantryIcon(label: string): L.DivIcon {
  return makeDivIcon(`
    <div class="mil-icon-stack">
      <svg width="36" height="22" viewBox="0 0 36 22">
        <rect x="1" y="1" width="34" height="20" fill="${COLORS.friendly}" stroke="white" stroke-width="2"/>
        <line x1="1" y1="1" x2="35" y2="21" stroke="white" stroke-width="2"/>
        <line x1="35" y1="1" x2="1" y2="21" stroke="white" stroke-width="2"/>
      </svg>
      <div class="mil-icon-label" style="color:${COLORS.friendly}">${label}</div>
    </div>
  `);
}

export function friendlyJtacIcon(label: string): L.DivIcon {
  return makeDivIcon(`
    <div class="mil-icon-stack">
      <svg width="36" height="22" viewBox="0 0 36 22">
        <rect x="1" y="1" width="34" height="20" fill="${COLORS.friendly}" stroke="white" stroke-width="2"/>
        <text x="18" y="15" text-anchor="middle" fill="white" font-family="monospace" font-size="11" font-weight="bold">JTAC</text>
      </svg>
      <div class="mil-icon-label" style="color:${COLORS.friendly}">${label}</div>
    </div>
  `);
}

// ── Enemy: red diamond with type label ──

export function enemyIcon(typeLabel: string, designation: string): L.DivIcon {
  return makeDivIcon(`
    <div class="mil-icon-stack">
      <svg width="32" height="32" viewBox="0 0 32 32">
        <polygon points="16,2 30,16 16,30 2,16" fill="${COLORS.enemy}" stroke="white" stroke-width="2"/>
        <text x="16" y="20" text-anchor="middle" fill="white" font-family="monospace" font-size="9" font-weight="bold">${typeLabel}</text>
      </svg>
      <div class="mil-icon-label" style="color:${COLORS.enemy}">${designation}</div>
    </div>
  `);
}

// ── Aircraft: green arrow oriented to heading ──

export function aircraftIcon(label: string, headingDeg: number): L.DivIcon {
  return makeDivIcon(`
    <div class="mil-icon-stack">
      <svg width="32" height="32" viewBox="0 0 32 32" style="transform:rotate(${headingDeg}deg);">
        <polygon points="16,2 26,28 16,22 6,28" fill="${COLORS.aircraft}" stroke="white" stroke-width="2"/>
      </svg>
      <div class="mil-icon-label" style="color:${COLORS.aircraft}">${label}</div>
    </div>
  `);
}

// ── Control point: yellow triangle ──

export function controlPointIcon(label: string): L.DivIcon {
  return makeDivIcon(`
    <div class="mil-icon-stack">
      <svg width="28" height="26" viewBox="0 0 28 26">
        <polygon points="14,2 26,24 2,24" fill="${COLORS.control}" stroke="white" stroke-width="2"/>
        <text x="14" y="20" text-anchor="middle" fill="black" font-family="monospace" font-size="9" font-weight="bold">${label}</text>
      </svg>
    </div>
  `);
}

// ── Helper: wrap HTML in a Leaflet DivIcon ──

function makeDivIcon(html: string): L.DivIcon {
  return L.divIcon({
    className: 'mil-marker',
    html,
    iconSize: ICON_SIZE,
    iconAnchor: ICON_ANCHOR,
  });
}
