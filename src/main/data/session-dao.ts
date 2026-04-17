// ═══════════════════════════════════════════════════════════════
// Session DAO — read/write session data to SQLite
// Only imports: better-sqlite3
// ═══════════════════════════════════════════════════════════════

import type Database from 'better-sqlite3';

export class SessionDao {
  constructor(private db: Database.Database) {}

  createSession(id: string, scenarioId: string, traineeName?: string): void {
    this.db.prepare(
      `INSERT INTO sessions (id, scenario_id, trainee_name, status, current_step)
       VALUES (?, ?, ?, 'active', 'routing_in')`
    ).run(id, scenarioId, traineeName || 'Unknown');
  }

  endSession(id: string, scoreData?: string): void {
    this.db.prepare(
      `UPDATE sessions SET status = 'complete', end_time = datetime('now'), score_data = ? WHERE id = ?`
    ).run(scoreData ?? null, id);
  }
}
