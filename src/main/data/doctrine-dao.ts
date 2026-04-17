// ═══════════════════════════════════════════════════════════════
// Doctrine DAO — reads doctrine rules from SQLite
// ═══════════════════════════════════════════════════════════════

import type Database from 'better-sqlite3';
import type { DoctrineRule } from '../../engine/types';

export class DoctrineDao {
  constructor(private db: Database.Database) {}

  getRules(): DoctrineRule[] {
    const row = this.db.prepare(
      'SELECT data FROM doctrine_data WHERE category = ?'
    ).get('doctrine_rules') as { data: string } | undefined;

    if (!row) return [];
    const raw = JSON.parse(row.data);
    return this.normalizeRules(raw);
  }

  private normalizeRules(raw: unknown): DoctrineRule[] {
    let entries: any[] = [];
    if (Array.isArray(raw)) {
      entries = raw;
    } else if (raw && typeof raw === 'object') {
      const obj = raw as any;
      entries = [...(obj.hardRequirements ?? []), ...(obj.softRequirements ?? [])];
    }
    return entries.map(r => ({
      id: r.id,
      name: r.name,
      description: r.description,
      reference: r.reference ?? r.jpReference,
      severity: (r.severity ?? '').toLowerCase() === 'hard' ? 'hard' as const :
                (r.severity ?? '').toLowerCase() === 'soft' ? 'soft' as const : undefined,
    }));
  }
}
