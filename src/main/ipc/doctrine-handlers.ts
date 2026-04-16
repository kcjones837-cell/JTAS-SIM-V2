// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Doctrine Data IPC Handlers
// Database queries for doctrine data, brevity codes, aircraft, etc.
// ═══════════════════════════════════════════════════════════════

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import {
  getDoctrineData,
  getAllCategories,
  searchBrevityCodes,
  getAircraftByPlatform,
  getWeaponById,
  getDoctrineRules,
  getDatabase,
} from '../db/database';
import type { Scenario } from '../../shared/types';

export function registerDoctrineHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.DB_QUERY, (_event, category: string) => {
    return getDoctrineData(category);
  });

  ipcMain.handle(IPC_CHANNELS.DB_CATEGORIES, () => {
    return getAllCategories();
  });

  ipcMain.handle(IPC_CHANNELS.DB_SEARCH_BREVITY, (_event, term: string) => {
    return searchBrevityCodes(term);
  });

  ipcMain.handle(IPC_CHANNELS.DB_GET_AIRCRAFT, (_event, platform: string) => {
    return getAircraftByPlatform(platform);
  });

  ipcMain.handle(IPC_CHANNELS.DB_GET_WEAPON, (_event, weaponId: string) => {
    return getWeaponById(weaponId);
  });

  ipcMain.handle(IPC_CHANNELS.DB_GET_DOCTRINE_RULES, (_event, severity?: string) => {
    return getDoctrineRules(severity as 'hard' | 'soft' | undefined);
  });

  ipcMain.handle(IPC_CHANNELS.DB_GET_SCENARIOS, () => {
    const db = getDatabase();
    if (!db) return [];
    return db.prepare('SELECT id, name, description, difficulty FROM scenarios ORDER BY name').all();
  });

  ipcMain.handle(IPC_CHANNELS.DB_GET_SCENARIO, (_event, id: string) => {
    const db = getDatabase();
    if (!db) return null;
    const row = db.prepare('SELECT * FROM scenarios WHERE id = ?').get(id) as
      { id: string; name: string; description: string; difficulty: string; data: string } | undefined;
    if (!row) return null;
    return { ...row, data: JSON.parse(row.data) as Scenario };
  });
}
