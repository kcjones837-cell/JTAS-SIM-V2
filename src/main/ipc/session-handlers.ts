// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Session Lifecycle IPC Handlers
// Start, end, get, and step management for training sessions
// ═══════════════════════════════════════════════════════════════

import { ipcMain } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { SessionStartResult } from '../../shared/ipc';
import type { AircraftEntity, CASStep, Engagement, Scenario } from '../../shared/types';
import { CloudLLMProvider, LocalLLMProvider } from '../ai/llm-provider';
import { PilotEngine } from '../ai/pilot-engine';
import { hydrateScenarioPositions, buildScenarioContext } from '../scenario/context-builder';
import { DoctrineEvaluator } from '../engines/doctrine-evaluator';
import { getDatabase } from '../db/database';
import { AppConfig } from '../config';
import {
  getActiveSession, setActiveSession, clearActiveSession,
  createEmptyStepResults, createEmptyDoctrineState,
} from './session-state';
import type { ActiveSession } from './session-state';
import type { ViolationHit } from '../engines/doctrine-evaluator';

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
  createDbSession(sessionId, scenario.id);

  const scenarioContext = buildScenarioContext(scenario);

  const engagementId = `eng_${Date.now()}`;
  const engagement: Engagement = {
    id: engagementId,
    engagementNumber: 1,
    type: 'cas_9line',
    completedSteps: [],
    activeStep: 'routing_in',
    result: 'pending',
  };

  const evaluator = new DoctrineEvaluator();
  evaluator.load();

  setActiveSession({
    sessionId, scenarioId: scenario.id, scenario, aircraft, jtacCallsign,
    currentStep: 'routing_in', engagement,
    pilotEngine: new PilotEngine({ provider: createLlmProvider(config) }),
    conversationHistory: [], scenarioContext,
    stepResults: createEmptyStepResults(),
    doctrineState: createEmptyDoctrineState(),
    doctrineEvaluator: evaluator,
  });

  console.log(`  Session started: ${sessionId} | ${scenario.name} | ${aircraft.callsign} | JTAC: ${jtacCallsign}`);
  return { sessionId, scenario, aircraft, jtacCallsign, currentStep: 'routing_in', engagementId, completedSteps: [] };
}

function createDbSession(sessionId: string, scenarioId: string): void {
  const db = getDatabase();
  if (!db) return;
  db.prepare(
    "INSERT INTO sessions (id, scenario_id, trainee_name, status, current_step) VALUES (?, ?, ?, 'active', 'routing_in')"
  ).run(sessionId, scenarioId, 'Trainee');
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

  ipcMain.handle(IPC_CHANNELS.SESSION_SET_STEP, (_event, step: CASStep) => {
    const s = getActiveSession();
    if (!s) return;
    s.currentStep = step;
    const db = getDatabase();
    if (db) db.prepare('UPDATE sessions SET current_step = ? WHERE id = ?').run(step, s.sessionId);
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_START, (_event, scenarioId: string, traineeName?: string) => {
    const db = getDatabase();
    if (!db) throw new Error('Database not initialized');
    const sessionId = `session_${Date.now()}`;
    db.prepare("INSERT INTO sessions (id, scenario_id, trainee_name, status, current_step) VALUES (?, ?, ?, 'active', 'request')")
      .run(sessionId, scenarioId, traineeName || 'Unknown');
    return sessionId;
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_END, (_event, sessionId: string, scoreData?: string) => {
    const db = getDatabase();
    if (!db) return;
    const payload = finalizeSession(sessionId) ?? scoreData ?? null;
    db.prepare("UPDATE sessions SET status = 'complete', end_time = datetime('now'), score_data = ? WHERE id = ?")
      .run(payload, sessionId);
    if (getActiveSession()?.sessionId === sessionId) clearActiveSession();
  });
}

/**
 * Run post-session doctrine evaluation and return a JSON payload that
 * captures final step results. Returns null when the session being
 * ended is not the currently-active one (so renderer-supplied scoreData wins).
 */
function finalizeSession(sessionId: string): string | null {
  const session = getActiveSession();
  if (!session || session.sessionId !== sessionId) return null;
  const transcript = buildTranscript(session);
  const postHits = session.doctrineEvaluator.evaluateSession(session, transcript);
  for (const hit of postHits) {
    persistPostSessionViolation(session, hit);
  }
  return JSON.stringify({ stepResults: session.stepResults });
}

function buildTranscript(session: ActiveSession): string {
  return session.conversationHistory.map(m => m.content).join('\n');
}

function persistPostSessionViolation(session: ActiveSession, hit: ViolationHit): void {
  const db = getDatabase();
  if (!db) return;
  const id = `viol_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  db.prepare(`
    INSERT INTO doctrine_violations (id, session_id, transmission_id, rule_id, rule_name,
      severity, description, doctrine_reference, cas_step, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, session.sessionId, null, hit.ruleId, hit.ruleName, hit.severity,
    hit.description, hit.reference || null, hit.casStep, new Date().toISOString());
  // Reflect in stepResults too.
  const result = session.stepResults[hit.casStep];
  if (!result.violations.includes(hit.ruleId)) result.violations.push(hit.ruleId);
  result.correct = false;
  if (!result.notes.includes(hit.description)) result.notes.push(hit.description);
}
