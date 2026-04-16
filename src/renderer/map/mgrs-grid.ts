// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — MGRS Grid Overlay
// Draws 1km grid lines and labels using the mgrs package.
// Refreshes on map move/zoom.
// ═══════════════════════════════════════════════════════════════

import L from 'leaflet';
import { forward, toPoint } from 'mgrs';

const GRID_LINE_COLOR = '#fbbf24';   // amber
const GRID_LINE_WEIGHT = 0.6;
const GRID_LINE_OPACITY = 0.5;
const MIN_ZOOM_FOR_GRID = 12;        // hide grid when zoomed too far out
const MAX_GRID_LINES = 60;            // safety cap to avoid runaway draws

export class MgrsGridOverlay {
  private map: L.Map;
  private layerGroup: L.LayerGroup;
  private moveHandler: () => void;

  constructor(map: L.Map) {
    this.map = map;
    this.layerGroup = L.layerGroup().addTo(map);
    this.moveHandler = () => this.redraw();
    map.on('moveend', this.moveHandler);
    map.on('zoomend', this.moveHandler);
    this.redraw();
  }

  remove(): void {
    this.map.off('moveend', this.moveHandler);
    this.map.off('zoomend', this.moveHandler);
    this.layerGroup.remove();
  }

  private redraw(): void {
    this.layerGroup.clearLayers();
    if (this.map.getZoom() < MIN_ZOOM_FOR_GRID) return;
    drawGrid(this.map, this.layerGroup);
  }
}

// ── Grid construction ──

function drawGrid(map: L.Map, layer: L.LayerGroup): void {
  const bounds = map.getBounds();
  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();

  const stepDeg = 0.009;  // ~1 km at mid latitudes — coarse but fast
  const latStart = Math.floor(sw.lat / stepDeg) * stepDeg;
  const latEnd = Math.ceil(ne.lat / stepDeg) * stepDeg;
  const lonStart = Math.floor(sw.lng / stepDeg) * stepDeg;
  const lonEnd = Math.ceil(ne.lng / stepDeg) * stepDeg;

  const latLines = Math.min(MAX_GRID_LINES, Math.ceil((latEnd - latStart) / stepDeg));
  const lonLines = Math.min(MAX_GRID_LINES, Math.ceil((lonEnd - lonStart) / stepDeg));

  drawLatitudeLines(layer, latStart, stepDeg, latLines, lonStart, lonEnd);
  drawLongitudeLines(layer, lonStart, stepDeg, lonLines, latStart, latEnd);
  labelGridSquares(layer, latStart, lonStart, stepDeg, latLines, lonLines);
}

function drawLatitudeLines(layer: L.LayerGroup, start: number, step: number, count: number, lonStart: number, lonEnd: number): void {
  for (let i = 0; i <= count; i++) {
    const lat = start + i * step;
    L.polyline([[lat, lonStart], [lat, lonEnd]], {
      color: GRID_LINE_COLOR, weight: GRID_LINE_WEIGHT, opacity: GRID_LINE_OPACITY, interactive: false,
    }).addTo(layer);
  }
}

function drawLongitudeLines(layer: L.LayerGroup, start: number, step: number, count: number, latStart: number, latEnd: number): void {
  for (let i = 0; i <= count; i++) {
    const lon = start + i * step;
    L.polyline([[latStart, lon], [latEnd, lon]], {
      color: GRID_LINE_COLOR, weight: GRID_LINE_WEIGHT, opacity: GRID_LINE_OPACITY, interactive: false,
    }).addTo(layer);
  }
}

function labelGridSquares(layer: L.LayerGroup, latStart: number, lonStart: number, step: number, latCount: number, lonCount: number): void {
  // Sparse labelling — every other cell to avoid clutter
  for (let i = 0; i < latCount; i += 2) {
    for (let j = 0; j < lonCount; j += 2) {
      const lat = latStart + i * step + step / 2;
      const lon = lonStart + j * step + step / 2;
      try {
        const mgrs = forward([lon, lat], 4); // 4-digit precision (10 m)
        const grid4 = mgrs.slice(-4);  // last 4 digits = the grid square reference
        L.marker([lat, lon], {
          icon: L.divIcon({ className: 'mgrs-grid-label', html: grid4, iconSize: [40, 12], iconAnchor: [20, 6] }),
          interactive: false,
        }).addTo(layer);
      } catch {
        // mgrs.forward can throw at extreme coordinates; ignore
      }
    }
  }
}

// Re-export for callers that want to format a single point
export function latLonToMgrs(lat: number, lon: number): string {
  try {
    return forward([lon, lat], 5);
  } catch {
    return '—';
  }
}

export function mgrsToLatLon(mgrs: string): L.LatLngTuple | null {
  try {
    const [lon, lat] = toPoint(mgrs);
    return [lat, lon];
  } catch {
    return null;
  }
}
