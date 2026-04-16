// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Doctrine Violation IPC Handlers
// Logging doctrine violations during training sessions
// ═══════════════════════════════════════════════════════════════

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { ViolationInput } from '../../shared/ipc';
import { getDatabase } from '../db/database';

export function registerViolationHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.DOCTRINE_VIOLATION, (_event, violation: ViolationInput) => {
    const db = getDatabase();
    if (!db) return;

    const id = `viol_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    db.prepare(`
      INSERT INTO doctrine_violations (id, session_id, transmission_id, rule_id, rule_name,
        severity, description, doctrine_reference, cas_step, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      violation.sessionId,
      violation.transmissionId || null,
      violation.ruleId,
      violation.ruleName,
      violation.severity,
      violation.description,
      violation.doctrineReference || null,
      violation.casStep || null,
      violation.timestamp || new Date().toISOString(),
    );

    return id;
  });
}
