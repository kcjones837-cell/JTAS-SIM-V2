// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Database Layer
// SQLite via better-sqlite3, seeds from JSON data files
// ═══════════════════════════════════════════════════════════════

import Database from 'better-sqlite3';
import * as fs from 'fs';
import * as path from 'path';
import type { BrevityCode, DoctrineRule, DoctrineRuleSet } from '../../shared/ipc';

let db: Database.Database | null = null;

export function getDatabase(): Database.Database | null {
  return db;
}

export async function initDatabase(dbPath: string, dataDir: string): Promise<void> {
  db = new Database(dbPath);

  // Enable WAL mode for better concurrent read performance
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Create schema
  createSchema(db);

  // Seed data from JSON files if tables are empty
  seedData(db, dataDir);
}

function createSchema(db: Database.Database): void {
  createDoctrineTable(db);
  createScenariosTable(db);
  createSessionsTable(db);
  createTransmissionsTable(db);
  createViolationsTable(db);
}

function createDoctrineTable(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS doctrine_data (
      id TEXT PRIMARY KEY, category TEXT NOT NULL, data TEXT NOT NULL,
      source TEXT, version TEXT, loaded_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_doctrine_category ON doctrine_data(category);
  `);
}

function createScenariosTable(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS scenarios (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT,
      difficulty TEXT NOT NULL CHECK(difficulty IN ('easy', 'medium', 'hard')),
      data TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
    );
  `);
}

function createSessionsTable(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, scenario_id TEXT NOT NULL REFERENCES scenarios(id),
      trainee_name TEXT, status TEXT NOT NULL CHECK(status IN ('active', 'paused', 'complete', 'aborted')),
      current_step TEXT, start_time TEXT DEFAULT (datetime('now')), end_time TEXT, score_data TEXT,
      FOREIGN KEY (scenario_id) REFERENCES scenarios(id)
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);
  `);
}

function createTransmissionsTable(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS transmissions (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id),
      timestamp TEXT NOT NULL, sender_role TEXT NOT NULL, sender_callsign TEXT NOT NULL,
      receiver_role TEXT, receiver_callsign TEXT, radio_net TEXT NOT NULL,
      content TEXT NOT NULL, cas_step TEXT, doctrine_flags TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_transmissions_session ON transmissions(session_id);
    CREATE INDEX IF NOT EXISTS idx_transmissions_step ON transmissions(cas_step);
  `);
}

function createViolationsTable(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS doctrine_violations (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id),
      transmission_id TEXT REFERENCES transmissions(id),
      rule_id TEXT NOT NULL, rule_name TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('hard', 'soft')),
      description TEXT NOT NULL, doctrine_reference TEXT, cas_step TEXT, timestamp TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_violations_session ON doctrine_violations(session_id);
    CREATE INDEX IF NOT EXISTS idx_violations_severity ON doctrine_violations(severity);
  `);
}

// ── Data Seeding ──

interface DataFileMapping {
  filename: string;
  category: string;
  description: string;
}

const DATA_FILES: DataFileMapping[] = [
  { filename: 'aircraft.json', category: 'aircraft', description: '10 aircraft platforms' },
  { filename: 'weapons.json', category: 'weapons', description: '41 air-delivered weapons' },
  { filename: 'artillery-systems.json', category: 'artillery', description: '8 artillery/mortar systems' },
  { filename: 'doctrine-rules.json', category: 'doctrine_rules', description: '34 doctrine validation rules' },
  { filename: 'red-tables.json', category: 'red_tables', description: '89 risk estimate distance entries' },
  { filename: 'brevity-codes.json', category: 'brevity_codes', description: '417 multi-service brevity codes' },
  { filename: 'call-for-fire.json', category: 'call_for_fire', description: 'CFF format and procedures' },
  { filename: 'medevac-casevac-gunship.json', category: 'medevac', description: 'MEDEVAC, CASEVAC, gunship CFF formats' },
  { filename: 'fdc-constraints.json', category: 'fdc_constraints', description: 'FDC constraint engine rules' },
  { filename: 'battery-employment.json', category: 'battery_employment', description: 'BCT organization and battery constraints' },
  { filename: 'mortar-employment.json', category: 'mortar_employment', description: 'Mortar ammo and constraints' },
  { filename: 'fscm-fire-direction.json', category: 'fscm_fire_direction', description: 'FSCMs and fire direction doctrine' },
  { filename: 'steps.json', category: 'cas_steps', description: '12-step CAS execution' },
  { filename: 'fscm-controls.json', category: 'fscm_controls', description: 'FSCM definitions' },
  { filename: 'radio-procedures.json', category: 'radio_procedures', description: 'Radio procedures' },
  { filename: 'control-points.json', category: 'control_points', description: 'IP, CP, BP, HA, EA definitions' },
  { filename: 'keyhole-template.json', category: 'keyhole_template', description: 'Keyhole sector template' },
  { filename: 'interval-guidance.json', category: 'interval_guidance', description: 'Attack interval guidance' },
  { filename: 'surface-air-threats.json', category: 'threats', description: '6 surface-to-air threat systems' },
  { filename: 'nsfs.json', category: 'nsfs', description: 'Naval surface fire support data' },
  { filename: 'schema-gap-fixes.json', category: 'gap_fixes', description: 'Fuel, talk-on, BDA, correlation, intervals' },
];

function seedData(db: Database.Database, dataDir: string): void {
  const count = db.prepare('SELECT COUNT(*) as n FROM doctrine_data').get() as { n: number };

  if (count.n > 0) {
    console.log(`  ℹ Database already seeded (${count.n} entries). Skipping.`);
    return;
  }

  console.log(`  ⏳ Seeding database from ${DATA_FILES.length} data files...`);

  const insert = db.prepare(`
    INSERT OR REPLACE INTO doctrine_data (id, category, data, source, version)
    VALUES (?, ?, ?, ?, ?)
  `);

  const seedTransaction = db.transaction(() => {
    let loaded = 0;
    let errors = 0;

    for (const file of DATA_FILES) {
      const filePath = path.join(dataDir, file.filename);

      if (!fs.existsSync(filePath)) {
        console.warn(`  ⚠ Missing data file: ${file.filename}`);
        errors++;
        continue;
      }

      try {
        const raw = fs.readFileSync(filePath, 'utf8');
        // Validate it's valid JSON
        JSON.parse(raw);

        insert.run(
          file.category,
          file.category,
          raw,
          file.filename,
          '1.0'
        );
        loaded++;
      } catch (err) {
        console.error(`  ✗ Error loading ${file.filename}:`, err);
        errors++;
      }
    }

    console.log(`  ✓ Seeded ${loaded}/${DATA_FILES.length} data files (${errors} errors)`);
  });

  seedTransaction();
}

// ── Query Helpers ──

export function getDoctrineData(category: string): unknown {
  if (!db) throw new Error('Database not initialized');

  const row = db.prepare('SELECT data FROM doctrine_data WHERE category = ?').get(category) as { data: string } | undefined;

  if (!row) return null;
  return JSON.parse(row.data) as unknown;
}

export function getAllCategories(): string[] {
  if (!db) throw new Error('Database not initialized');

  const rows = db.prepare('SELECT DISTINCT category FROM doctrine_data ORDER BY category').all() as { category: string }[];
  return rows.map(r => r.category);
}

export function searchBrevityCodes(term: string): BrevityCode[] {
  const data = getDoctrineData('brevity_codes');
  if (!data || !Array.isArray(data)) return [];

  const upper = term.toUpperCase();
  return (data as BrevityCode[]).filter((code) =>
    code.term?.toUpperCase().includes(upper) ||
    code.definition?.toUpperCase().includes(upper)
  );
}

export function getAircraftByPlatform(platform: string): unknown {
  const data = getDoctrineData('aircraft');
  if (!data || !Array.isArray(data)) return null;

  return (data as Array<{ platform: string }>).find((ac) => ac.platform === platform) ?? null;
}

export function getWeaponById(weaponId: string): unknown {
  const data = getDoctrineData('weapons');
  if (!data || !Array.isArray(data)) return null;

  return (data as Array<{ id: string; designation?: string }>).find(
    (w) => w.id === weaponId || w.designation === weaponId
  ) ?? null;
}

export function getDoctrineRules(severity?: 'hard' | 'soft'): DoctrineRule[] {
  const data = getDoctrineData('doctrine_rules');
  const rules: DoctrineRule[] = Array.isArray(data)
    ? (data as DoctrineRule[])
    : ((data as DoctrineRuleSet | null)?.hardRequirements ?? [])
        .concat((data as DoctrineRuleSet | null)?.softRequirements ?? []);
  if (severity) {
    return rules.filter((r) =>
      severity === 'hard' ? r.id?.startsWith('HR') : r.id?.startsWith('SR')
    );
  }
  return rules;
}
