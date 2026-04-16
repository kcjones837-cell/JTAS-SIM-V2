// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Renderer Session Types & Helpers
// Shared across session-related React components
// ═══════════════════════════════════════════════════════════════

import type { CASStep, Scenario, AircraftEntity } from '../shared/types';

export interface CommsMessage {
  id: string;
  timestamp: string;
  sender: 'jtac' | 'pilot' | 'system';
  callsign: string;
  content: string;
  step: CASStep;
}

export interface SessionData {
  sessionId: string;
  scenario: Scenario;
  aircraft: AircraftEntity;
  jtacCallsign: string;
  currentStep: CASStep;
  completedSteps: CASStep[];
}

export function formatTime(date: Date): string {
  return date.toTimeString().slice(0, 8);
}
