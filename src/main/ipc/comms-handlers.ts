// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Communications IPC Handlers
// JTAC-to-pilot messaging and transmission logging
// ═══════════════════════════════════════════════════════════════

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { JtacSendPayload, PilotResponseResult, TransmissionInput } from '../../shared/ipc';
import type { CASStep } from '../../shared/types';
import { detectSteps, PilotEngine, PilotRequest } from '../ai/pilot-engine';
import type { LLMResponse } from '../ai/llm-provider';
import { getDatabase } from '../db/database';
import {
  getActiveSession, generateTxId, addCompletedSteps, markStepVisited,
  setStepCorrect, addStepViolation, addStepNote, ActiveSession,
} from './session-state';
import type { ViolationHit } from '../engines/doctrine-evaluator';
import { validateStep } from '../engines/step-validator';

const LLM_RETRY_DELAY_MS = 2000;
const LLM_MAX_ATTEMPTS = 2;
const LLM_FAILURE_MESSAGE = '[SYSTEM] Pilot transmission lost. Comms degraded — please re-transmit.';

function logTransmissionToDb(
  sessionId: string, senderRole: string, senderCallsign: string,
  receiverRole: string, receiverCallsign: string, content: string, step: CASStep,
): string {
  const db = getDatabase();
  if (!db) return '';
  const id = generateTxId();
  db.prepare(
    `INSERT INTO transmissions (id, session_id, timestamp, sender_role, sender_callsign,
      receiver_role, receiver_callsign, radio_net, content, cas_step)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, sessionId, new Date().toISOString(),
    senderRole, senderCallsign, receiverRole, receiverCallsign, 'tad', content, step);
  return id;
}

function persistViolation(sessionId: string, transmissionId: string, hit: ViolationHit): void {
  const db = getDatabase();
  if (!db) return;
  const id = `viol_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  db.prepare(`
    INSERT INTO doctrine_violations (id, session_id, transmission_id, rule_id, rule_name,
      severity, description, doctrine_reference, cas_step, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, sessionId, transmissionId || null, hit.ruleId, hit.ruleName,
    hit.severity, hit.description, hit.reference || null, hit.casStep,
    new Date().toISOString());
}

interface DetectionResult {
  activeStep: CASStep;
  matchedSteps: CASStep[];
  completedSteps: CASStep[];
}

function processStepDetection(session: ActiveSession, jtacContent: string, pilotContent: string): DetectionResult {
  const result = detectSteps(jtacContent, pilotContent, session.currentStep);
  addCompletedSteps(session, result.matchedSteps);
  for (const step of result.matchedSteps) markStepVisited(session, step);
  if (result.activeStep) {
    session.currentStep = result.activeStep;
    session.engagement.activeStep = result.activeStep;
    const db = getDatabase();
    if (db) db.prepare('UPDATE sessions SET current_step = ? WHERE id = ?').run(result.activeStep, session.sessionId);
  }
  if (result.matchedSteps.length > 0) {
    console.log(`  [STEP] Matched: ${result.matchedSteps.join(',')} | Active: ${result.activeStep ?? session.currentStep}`);
  }
  return {
    activeStep: result.activeStep ?? session.currentStep,
    matchedSteps: result.matchedSteps,
    completedSteps: [...session.engagement.completedSteps],
  };
}

/**
 * Evaluate doctrine rules + step correctness for this exchange.
 * Persists violations and updates stepResults on the session.
 */
function evaluateExchange(
  session: ActiveSession, jtacMsg: string, pilotMsg: string,
  matchedSteps: CASStep[], pilotTxId: string,
): void {
  const hits = session.doctrineEvaluator.evaluate(jtacMsg, pilotMsg, session);
  for (const hit of hits) {
    persistViolation(session.sessionId, pilotTxId, hit);
    addStepViolation(session, hit.casStep, hit.ruleId);
    addStepNote(session, hit.casStep, hit.description);
    console.log(`  [DOCTRINE] ${hit.severity.toUpperCase()} ${hit.ruleId}: ${hit.description}`);
  }
  for (const step of matchedSteps) {
    const validation = validateStep(step, jtacMsg, pilotMsg, session, hits);
    if (!validation.correct) {
      addStepNote(session, step, validation.note);
      setStepCorrect(session, step, false);
    } else {
      setStepCorrect(session, step, true);
    }
  }
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function generateWithRetry(engine: PilotEngine, request: PilotRequest): Promise<LLMResponse> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= LLM_MAX_ATTEMPTS; attempt++) {
    try {
      return await engine.generateResponse(request);
    } catch (err: unknown) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      console.error(`  [COMMS] LLM attempt ${attempt}/${LLM_MAX_ATTEMPTS} failed:`, message);
      if (attempt < LLM_MAX_ATTEMPTS) {
        await delay(LLM_RETRY_DELAY_MS);
      }
    }
  }
  throw lastError;
}

function buildFailureResponse(session: ActiveSession): PilotResponseResult {
  return {
    content: LLM_FAILURE_MESSAGE,
    pilotCallsign: session.aircraft.callsign,
    tokensUsed: 0, latency_ms: 0,
    error: 'llm_unavailable',
    activeStep: session.currentStep,
    matchedSteps: [],
    completedSteps: [...session.engagement.completedSteps],
  };
}

async function handleJtacSend(payload: JtacSendPayload): Promise<PilotResponseResult> {
  const session = getActiveSession();
  if (!session) throw new Error('No active session');

  const { content, currentStep } = payload;
  session.currentStep = currentStep;

  logTransmissionToDb(session.sessionId, 'jtac', session.jtacCallsign, 'pilot', session.aircraft.callsign, content, currentStep);

  try {
    const response = await generateWithRetry(session.pilotEngine, {
      jtacMessage: content, currentStep, aircraft: session.aircraft,
      jtacCallsign: session.jtacCallsign, conversationHistory: session.conversationHistory,
      scenarioContext: session.scenarioContext,
    });

    session.conversationHistory.push({ role: 'user', content }, { role: 'assistant', content: response.content });
    const detection = processStepDetection(session, content, response.content);
    const pilotTxId = logTransmissionToDb(session.sessionId, 'pilot', session.aircraft.callsign, 'jtac', session.jtacCallsign, response.content, detection.activeStep);
    evaluateExchange(session, content, response.content, detection.matchedSteps, pilotTxId);

    return {
      content: response.content,
      pilotCallsign: session.aircraft.callsign,
      tokensUsed: response.tokensUsed,
      latency_ms: response.latency_ms,
      activeStep: detection.activeStep,
      matchedSteps: detection.matchedSteps,
      completedSteps: detection.completedSteps,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('  [COMMS] LLM Error after all retries:', message);
    return buildFailureResponse(session);
  }
}

function handleCommsSend(transmission: TransmissionInput): string | undefined {
  const db = getDatabase();
  if (!db) return undefined;

  const id = generateTxId();
  db.prepare(
    `INSERT INTO transmissions (id, session_id, timestamp, sender_role, sender_callsign,
      receiver_role, receiver_callsign, radio_net, content, cas_step, doctrine_flags)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, transmission.sessionId, transmission.timestamp || new Date().toISOString(),
    transmission.senderRole, transmission.senderCallsign,
    transmission.receiverRole || null, transmission.receiverCallsign || null,
    transmission.radioNet || 'tad', transmission.content,
    transmission.casStep || null, transmission.doctrineFlags || null);
  return id;
}

export function registerCommsHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.COMMS_JTAC_SEND, (_event, payload: JtacSendPayload) => handleJtacSend(payload));
  ipcMain.handle(IPC_CHANNELS.COMMS_SEND, (_event, transmission: TransmissionInput) => handleCommsSend(transmission));
}
