// ═══════════════════════════════════════════════════════════════
// Transmission DAO — read/write transmission log
// ═══════════════════════════════════════════════════════════════

import type Database from 'better-sqlite3';

export class TransmissionDao {
  constructor(private db: Database.Database) {}

  log(
    sessionId: string, senderRole: string, senderCallsign: string,
    receiverRole: string, receiverCallsign: string,
    content: string, step: string
  ): string {
    const id = `tx_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    this.db.prepare(
      `INSERT INTO transmissions (id, session_id, timestamp, sender_role, sender_callsign,
         receiver_role, receiver_callsign, radio_net, content, cas_step)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, sessionId, new Date().toISOString(),
      senderRole, senderCallsign, receiverRole, receiverCallsign,
      'tad', content, step);
    return id;
  }
}
