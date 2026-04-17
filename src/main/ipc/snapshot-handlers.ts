// ═══════════════════════════════════════════════════════════════
// Snapshot Handlers — serves step results + violations to renderer
// ═══════════════════════════════════════════════════════════════

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { SnapshotData } from '../../shared/ipc';
import type { DoctrineViolation } from '../../shared/types';
import type { StepResults } from '../../engine/types';
import { createEmptyStepResults } from '../../engine/types';
import { getDatabase } from '../db/database';
import { getActiveSession } from '../handlers/session-state';

interface ViolationRow {
  id: string;
  transmission_id: string | null;
  rule_id: string;
  rule_name: string;
  severity: 'hard' | 'soft';
  description: string;
  doctrine_reference: string | null;
  cas_step: string | null;
  timestamp: string;
}

function rowToViolation(row: ViolationRow): DoctrineViolation {
  return {
    id: row.id,
    timestamp: row.timestamp,
    transmissionId: row.transmission_id ?? '',
    ruleId: row.rule_id,
    ruleName: row.rule_name,
    severity: row.severity,
    description: row.description,
    doctrineReference: row.doctrine_reference ?? '',
    casStep: (row.cas_step ?? 'routing_in') as DoctrineViolation['casStep'],
  };
}

function fetchViolations(sessionId: string): DoctrineViolation[] {
  const db = getDatabase();
  if (!db) return [];
  const rows = db.prepare(
    'SELECT * FROM doctrine_violations WHERE session_id = ? ORDER BY timestamp ASC',
  ).all(sessionId) as ViolationRow[];
  return rows.map(rowToViolation);
}

function fetchStepResultsFromDb(sessionId: string): StepResults | null {
  const db = getDatabase();
  if (!db) return null;
  const row = db.prepare('SELECT score_data FROM sessions WHERE id = ?').get(sessionId) as
    { score_data: string | null } | undefined;
  if (!row?.score_data) return null;
  try {
    const parsed = JSON.parse(row.score_data) as { stepResults?: StepResults };
    return parsed.stepResults ?? null;
  } catch {
    return null;
  }
}

function resolveStepResults(sessionId: string): StepResults {
  const active = getActiveSession();
  if (active?.sessionId === sessionId) return active.stepResults;
  return fetchStepResultsFromDb(sessionId) ?? createEmptyStepResults();
}

function handleGetSnapshotData(sessionId: string): SnapshotData {
  return {
    stepResults: resolveStepResults(sessionId),
    violations: fetchViolations(sessionId),
  };
}

export function registerSnapshotHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.DB_GET_SESSION_VIOLATIONS, (_event, sessionId: string) =>
    fetchViolations(sessionId),
  );
  ipcMain.handle(IPC_CHANNELS.SESSION_GET_SNAPSHOT_DATA, (_event, sessionId: string) =>
    handleGetSnapshotData(sessionId),
  );
}
