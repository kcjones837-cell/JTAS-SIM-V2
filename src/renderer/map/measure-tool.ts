// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Distance / Bearing Measurement Tool
// Toggle on, click two points, get meters + true bearing.
// Critical for danger close assessment.
// ═══════════════════════════════════════════════════════════════

import L from 'leaflet';

const LINE_COLOR = '#fbbf24';
const LINE_WEIGHT = 2;
const EARTH_RADIUS_M = 6371000;

export class MeasureTool {
  private map: L.Map;
  private layerGroup: L.LayerGroup;
  private active = false;
  private firstPoint: L.LatLng | null = null;
  private clickHandler: (e: L.LeafletMouseEvent) => void;

  constructor(map: L.Map) {
    this.map = map;
    this.layerGroup = L.layerGroup().addTo(map);
    this.clickHandler = (e) => this.handleClick(e);
  }

  toggle(): boolean {
    this.active = !this.active;
    if (this.active) {
      this.map.on('click', this.clickHandler);
      this.firstPoint = null;
    } else {
      this.map.off('click', this.clickHandler);
      this.layerGroup.clearLayers();
      this.firstPoint = null;
    }
    return this.active;
  }

  isActive(): boolean {
    return this.active;
  }

  clear(): void {
    this.layerGroup.clearLayers();
    this.firstPoint = null;
  }

  private handleClick(e: L.LeafletMouseEvent): void {
    if (!this.firstPoint) {
      this.firstPoint = e.latlng;
      L.circleMarker(e.latlng, { color: LINE_COLOR, radius: 5 }).addTo(this.layerGroup);
      return;
    }
    drawMeasurement(this.layerGroup, this.firstPoint, e.latlng);
    this.firstPoint = null;
  }
}

// ── Drawing helpers ──

function drawMeasurement(layer: L.LayerGroup, a: L.LatLng, b: L.LatLng): void {
  const distM = haversineMeters(a, b);
  const bearing = trueBearingDeg(a, b);
  const midpoint = L.latLng((a.lat + b.lat) / 2, (a.lng + b.lng) / 2);

  L.polyline([a, b], { color: LINE_COLOR, weight: LINE_WEIGHT, dashArray: '6,4' }).addTo(layer);
  L.circleMarker(b, { color: LINE_COLOR, radius: 5 }).addTo(layer);

  const labelHtml = `${Math.round(distM)} m / ${Math.round(bearing)}°T`;
  L.marker(midpoint, {
    icon: L.divIcon({ className: 'measure-label', html: labelHtml, iconSize: [120, 22], iconAnchor: [60, 11] }),
    interactive: false,
  }).addTo(layer);
}

// ── Math ──

function haversineMeters(a: L.LatLng, b: L.LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function trueBearingDeg(a: L.LatLng, b: L.LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLon = toRad(b.lng - a.lng);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const brng = toDeg(Math.atan2(y, x));
  return (brng + 360) % 360;
}
