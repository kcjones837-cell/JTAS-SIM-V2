import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { SessionData } from '../session-types';
import type { GridPosition } from '../../shared/types';
import { addEntityMarkers, addFscmOverlays } from '../map/map-markers';
import { MgrsGridOverlay } from '../map/mgrs-grid';
import { MeasureTool } from '../map/measure-tool';

interface Props {
  session: SessionData;
}

const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
const DEFAULT_ZOOM = 14;

function toLatLng(pos: GridPosition | undefined): L.LatLngTuple | null {
  if (!pos || pos.lat == null || pos.lon == null) return null;
  return [pos.lat, pos.lon];
}

function computeMapCenter(session: SessionData): L.LatLngTuple {
  return toLatLng(session.scenario.enemyTargets?.[0]?.position)
    ?? toLatLng(session.scenario.friendlyForces?.[0]?.position)
    ?? toLatLng(session.aircraft.position)
    ?? [0, 0];
}

export function TacticalMap({ session }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureToolRef = useRef<MeasureTool | null>(null);
  const [measureActive, setMeasureActive] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    const center = computeMapCenter(session);
    const map = L.map(containerRef.current, { zoomControl: true, attributionControl: true })
      .setView(center, DEFAULT_ZOOM);
    L.tileLayer(OSM_TILE_URL, { attribution: OSM_ATTRIBUTION, maxZoom: 19 }).addTo(map);

    addEntityMarkers(map, session);
    addFscmOverlays(map, session.scenario.fscms);
    const grid = new MgrsGridOverlay(map);
    measureToolRef.current = new MeasureTool(map);

    return () => {
      grid.remove();
      measureToolRef.current = null;
      map.remove();
    };
  }, [session]);

  const handleMeasureToggle = () => {
    if (!measureToolRef.current) return;
    const active = measureToolRef.current.toggle();
    setMeasureActive(active);
  };

  const handleMeasureClear = () => {
    measureToolRef.current?.clear();
  };

  return (
    <div className="w-1/2 bg-gray-900 border-r border-gray-700 flex flex-col">
      <MapToolbar
        measureActive={measureActive}
        onMeasureToggle={handleMeasureToggle}
        onMeasureClear={handleMeasureClear}
      />
      <div ref={containerRef} className="flex-1" />
    </div>
  );
}

interface MapToolbarProps {
  measureActive: boolean;
  onMeasureToggle: () => void;
  onMeasureClear: () => void;
}

function MapToolbar({ measureActive, onMeasureToggle, onMeasureClear }: MapToolbarProps) {
  return (
    <div className="bg-gray-800 px-3 py-2 border-b border-gray-700 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <span className="text-gray-400 text-sm font-semibold">TACTICAL MAP</span>
        <span className="text-gray-600 text-xs font-mono">
          <span style={{ color: '#4472C4' }}>● FRIENDLY</span> &nbsp;
          <span style={{ color: '#FF0000' }}>● ENEMY</span> &nbsp;
          <span style={{ color: '#00B050' }}>● AIRCRAFT</span>
        </span>
      </div>
      <div className="flex gap-2">
        <button
          onClick={onMeasureToggle}
          className={`px-3 py-1 text-xs font-mono rounded ${measureActive ? 'bg-amber-500 text-black font-bold' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}
          title="Click two points to measure distance and bearing"
        >
          {measureActive ? 'MEASURING…' : 'MEASURE'}
        </button>
        <button
          onClick={onMeasureClear}
          className="px-3 py-1 text-xs font-mono rounded bg-gray-700 hover:bg-gray-600 text-gray-300"
          title="Clear measurement lines"
        >
          CLEAR
        </button>
      </div>
    </div>
  );
}
