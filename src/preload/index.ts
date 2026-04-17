// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Preload Script
// Exposes safe IPC methods to the renderer via contextBridge
// ═══════════════════════════════════════════════════════════════

import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC_CHANNELS,
  type SessionStartResult,
  type ActiveSessionInfo,
  type PilotResponseResult,
  type TransmissionInput,
  type ViolationInput,
  type ScenarioSummary,
  type BrevityCode,
  type DoctrineRule,
  type SnapshotData,
} from '../shared/ipc';
import type { CASStep, DoctrineViolation } from '../shared/types';

contextBridge.exposeInMainWorld('api', {
  // ── Doctrine Data ──
  getDoctrineData: (category: string): Promise<unknown> =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_QUERY, category),

  getCategories: (): Promise<string[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_CATEGORIES),

  searchBrevity: (term: string): Promise<BrevityCode[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_SEARCH_BREVITY, term),

  getAircraft: (platform: string): Promise<unknown> =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_GET_AIRCRAFT, platform),

  getWeapon: (weaponId: string): Promise<unknown> =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_GET_WEAPON, weaponId),

  getDoctrineRules: (severity?: string): Promise<DoctrineRule[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_GET_DOCTRINE_RULES, severity),

  // ── Scenarios ──
  getScenarios: (): Promise<ScenarioSummary[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_GET_SCENARIOS),

  getScenario: (id: string): Promise<ScenarioSummary | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_GET_SCENARIO, id),

  // ── Session Management ──
  startScenarioSession: (scenarioFile: string): Promise<SessionStartResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.SESSION_START_SCENARIO, scenarioFile),

  startSession: (scenarioId: string, traineeName?: string): Promise<string> =>
    ipcRenderer.invoke(IPC_CHANNELS.SESSION_START, scenarioId, traineeName),

  endSession: (sessionId: string, scoreData?: string): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.SESSION_END, sessionId, scoreData),

  getActiveSession: (): Promise<ActiveSessionInfo | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.SESSION_GET_ACTIVE),

  setStep: (step: CASStep): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.SESSION_SET_STEP, step),

  // ── Communications ──
  sendJtacMessage: (content: string, currentStep: CASStep): Promise<PilotResponseResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.COMMS_JTAC_SEND, { content, currentStep }),

  sendTransmission: (transmission: TransmissionInput): Promise<string> =>
    ipcRenderer.invoke(IPC_CHANNELS.COMMS_SEND, transmission),

  onReceiveTransmission: (callback: (transmission: TransmissionInput) => void) => {
    ipcRenderer.on(IPC_CHANNELS.COMMS_RECEIVE, (_event, transmission) => callback(transmission));
    return () => ipcRenderer.removeAllListeners(IPC_CHANNELS.COMMS_RECEIVE);
  },

  // ── Doctrine Validation ──
  logViolation: (violation: ViolationInput): Promise<string> =>
    ipcRenderer.invoke(IPC_CHANNELS.DOCTRINE_VIOLATION, violation),

  onDoctrineViolation: (callback: (violation: ViolationInput) => void) => {
    ipcRenderer.on(IPC_CHANNELS.DOCTRINE_VIOLATION, (_event, violation) => callback(violation));
    return () => ipcRenderer.removeAllListeners(IPC_CHANNELS.DOCTRINE_VIOLATION);
  },

  getSessionViolations: (sessionId: string): Promise<DoctrineViolation[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_GET_SESSION_VIOLATIONS, sessionId),

  getSnapshotData: (sessionId: string): Promise<SnapshotData | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.SESSION_GET_SNAPSHOT_DATA, sessionId),
});

// JTACSimAPI interface lives in shared/ipc.ts — single source of truth
// Window.api declaration is in renderer/env.d.ts (renderer tsconfig scope)
export type { JTACSimAPI } from '../shared/ipc';
