// ═══════════════════════════════════════════════════════════════
// Violation DAO — read/write doctrine violations
// ═══════════════════════════════════════════════════════════════

import type Database from 'better-sqlite3';
import type { ViolationHit } from '../../engine/types';

export class ViolationDao {
  constructor(private db: Database.Database) {}

  logViolation(sessionId: string, transmissionId: string | null, hit: ViolationHit): void {
    const id = `viol_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    this.db.prepare(
      `INSERT INTO doctrine_violations (id, session_id, transmission_id, rule_id, rule_name,
         severity, description, doctrine_reference, cas_step, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, sessionId, transmissionId, hit.ruleId, hit.ruleName,
      hit.severity, hit.description, hit.reference ?? null, hit.casStep,
      new Date().toISOString());
  }

  logAll(sessionId: string, transmissionId: string | null, hits: ViolationHit[]): void {
    for (const hit of hits) this.logViolation(sessionId, transmissionId, hit);
  }

  getSessionViolations(sessionId: string): any[] {
    return this.db.prepare(
      'SELECT * FROM doctrine_violations WHERE session_id = ? ORDER BY timestamp'
    ).all(sessionId);
  }
}
