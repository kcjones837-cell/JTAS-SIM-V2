// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Session Lifecycle IPC Handlers
// Start, end, get, and step management for training sessions
// ═══════════════════════════════════════════════════════════════

import { ipcMain } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { SessionStartResult } from '../../shared/ipc';
import type { AircraftEntity, Scenario } from '../../shared/types';
import type { CASStepId } from '../../engine/types';
import { createEmptyStepResults, createEmptyDoctrineState } from '../../engine/types';
import { evaluateSession } from '../../engine/doctrine-evaluator';
import { CloudLLMProvider, LocalLLMProvider } from '../ai/llm-provider';
import { PilotAi } from '../ai/pilot-ai';
import { hydrateScenarioPositions, buildScenarioContext } from '../scenario/context-builder';
import { getDatabase } from '../db/database';
import { AppConfig } from '../config';
import { getActiveSession, setActiveSession, clearActiveSession } from '../handlers/session-state';
import { SessionDao } from '../data/session-dao';
import { TransmissionDao } from '../data/transmission-dao';
import { ViolationDao } from '../data/violation-dao';
import { DoctrineDao } from '../data/doctrine-dao';

const DEFAULT_JTAC_CALLSIGN = 'JTAC 01';

function createLlmProvider(config: AppConfig) {
  if (config.llm.provider === 'cloud') {
    return new CloudLLMProvider({
      apiKey: config.llm.cloud.apiKey,
      baseUrl: config.llm.cloud.baseUrl,
      defaultModel: config.llm.cloud.defaultModel,
      modelByRole: config.llm.cloud.modelByRole,
    });
  }
  return new LocalLLMProvider({
    baseUrl: config.llm.local.baseUrl,
    model: config.llm.local.model,
  });
}

function resolveJtacCallsign(scenario: Scenario): string {
  if (scenario.jtacCallsign) return scenario.jtacCallsign;
  return scenario.friendlyForces?.[0]?.callsign || DEFAULT_JTAC_CALLSIGN;
}

function insertScenarioIfMissing(scenario: Scenario): void {
  const db = getDatabase();
  if (!db) return;
  const existing = db.prepare('SELECT id FROM scenarios WHERE id = ?').get(scenario.id);
  if (existing) return;
  db.prepare(
    'INSERT INTO scenarios (id, name, description, difficulty, data) VALUES (?, ?, ?, ?, ?)'
  ).run(scenario.id, scenario.name, scenario.description, scenario.difficulty, JSON.stringify(scenario));
}

function handleStartScenario(config: AppConfig, scenarioFile: string): SessionStartResult {
  const scenarioPath = path.join(config.dataDir, 'scenarios', scenarioFile);
  if (!fs.existsSync(scenarioPath)) throw new Error(`Scenario file not found: ${scenarioPath}`);

  const rawScenario = JSON.parse(fs.readFileSync(scenarioPath, 'utf8')) as Scenario;
  const scenario = hydrateScenarioPositions(rawScenario);
  const aircraft = scenario.aircraft[0] as AircraftEntity;
  const jtacCallsign = resolveJtacCallsign(scenario);
  const sessionId = `session_${Date.now()}`;

  insertScenarioIfMissing(scenario);

  const db = getDatabase();
  if (!db) throw new Error('Database not initialized');

  const sessionDao = new SessionDao(db);
  const transmissionDao = new TransmissionDao(db);
  const violationDao = new ViolationDao(db);
  const doctrineDao = new DoctrineDao(db);

  sessionDao.createSession(sessionId, scenario.id, 'Trainee');
  const rules = doctrineDao.getRules();
  console.log(`  [DOCTRINE] Loaded ${rules.length} rules (${rules.filter(r => r.id?.startsWith('HR')).length} hard, ${rules.filter(r => r.id?.startsWith('SR')).length} soft).`);

  const scenarioContext = buildScenarioContext(scenario);

  setActiveSession({
    sessionId, scenarioId: scenario.id, scenario, aircraft, jtacCallsign,
    currentStep: 'routing_in',
    engagement: { id: `eng_${Date.now()}`, completedSteps: new Set(), activeStep: 'routing_in' },
    pilotAi: new PilotAi({ provider: createLlmProvider(config) }),
    conversationHistory: [],
    scenarioContext,
    stepResults: createEmptyStepResults(),
    doctrineState: createEmptyDoctrineState(),
    rules,
    transmissionDao,
    violationDao,
  });

  console.log(`  Session started: ${sessionId} | ${scenario.name} | ${aircraft.callsign} | JTAC: ${jtacCallsign}`);
  return { sessionId, scenario, aircraft, jtacCallsign, currentStep: 'routing_in', engagementId: `eng_${Date.now()}`, completedSteps: [] };
}

function finalizeSession(sessionId: string): string | null {
  const session = getActiveSession();
  if (!session || session.sessionId !== sessionId) return null;
  const transcript = session.conversationHistory.map(m => m.content).join('\n');
  const postHits = evaluateSession(session.rules, session.doctrineState, transcript);
  session.violationDao.logAll(session.sessionId, null, postHits);
  for (const hit of postHits) {
    const sr = session.stepResults[hit.casStep];
    if (!sr.violations.includes(hit.ruleId)) sr.violations.push(hit.ruleId);
    sr.correct = false;
    sr.notes.push(hit.description);
  }
  return JSON.stringify({ stepResults: session.stepResults });
}

export function registerSessionHandlers(config: AppConfig): void {
  ipcMain.handle(IPC_CHANNELS.SESSION_START_SCENARIO, (_event, scenarioFile: string) => {
    return handleStartScenario(config, scenarioFile);
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_GET_ACTIVE, () => {
    const s = getActiveSession();
    if (!s) return null;
    return { sessionId: s.sessionId, scenarioId: s.scenarioId, aircraft: s.aircraft, jtacCallsign: s.jtacCallsign, currentStep: s.currentStep };
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_SET_STEP, (_event, step: string) => {
    const s = getActiveSession();
    if (!s) return;
    s.currentStep = step as CASStepId;
    const db = getDatabase();
    if (db) db.prepare('UPDATE sessions SET current_step = ? WHERE id = ?').run(step, s.sessionId);
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_START, (_event, scenarioId: string, traineeName?: string) => {
    const db = getDatabase();
    if (!db) throw new Error('Database not initialized');
    const sessionId = `session_${Date.now()}`;
    new SessionDao(db).createSession(sessionId, scenarioId, traineeName);
    return sessionId;
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_END, (_event, sessionId: string, scoreData?: string) => {
    const db = getDatabase();
    if (!db) return;
    const payload = finalizeSession(sessionId) ?? scoreData ?? null;
    new SessionDao(db).endSession(sessionId, payload ?? undefined);
    if (getActiveSession()?.sessionId === sessionId) clearActiveSession();
  });
}
