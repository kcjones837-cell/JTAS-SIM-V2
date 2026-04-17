// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Communications IPC Handlers
// Orchestrates: engine (step detection, doctrine eval, validation)
//               + AI (pilot response) + data (DB logging)
// ═══════════════════════════════════════════════════════════════

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { JtacSendPayload, PilotResponseResult, TransmissionInput } from '../../shared/ipc';
import type { CASStepId } from '../../engine/types';
import { detectSteps } from '../../engine/step-detector';
import { evaluateTransmission, updateDoctrineState } from '../../engine/doctrine-evaluator';
import { validateStep } from '../../engine/step-validator';
import { isDangerClose } from '../../engine/danger-close';
import type { ActiveSession } from '../handlers/session-state';
import { getActiveSession } from '../handlers/session-state';

const LLM_RETRY_DELAY_MS = 2000;
const LLM_MAX_ATTEMPTS = 2;
const LLM_FAILURE_MESSAGE = '[SYSTEM] Pilot transmission lost. Comms degraded — please re-transmit.';

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function generateWithRetry(session: ActiveSession, jtacMessage: string): Promise<string> {
  for (let attempt = 0; attempt < LLM_MAX_ATTEMPTS; attempt++) {
    try {
      return await session.pilotAi.generate(
        jtacMessage, session.currentStep, session.aircraft,
        session.jtacCallsign, session.scenarioContext, session.conversationHistory
      );
    } catch (err) {
      console.error(`  [LLM] Attempt ${attempt + 1} failed:`, err);
      if (attempt < LLM_MAX_ATTEMPTS - 1) await delay(LLM_RETRY_DELAY_MS);
    }
  }
  return LLM_FAILURE_MESSAGE;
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
  session.currentStep = currentStep as CASStepId;

  // 1. Log JTAC transmission
  session.transmissionDao.log(
    session.sessionId, 'jtac', session.jtacCallsign,
    'pilot', session.aircraft.callsign, content, session.currentStep
  );

  try {
    // 2. Generate pilot response (AI layer)
    const pilotResponse = await generateWithRetry(session, content);

    // 3. Update conversation history
    session.conversationHistory.push(
      { role: 'user', content },
      { role: 'assistant', content: pilotResponse }
    );

    // 4. Detect steps (ENGINE layer)
    const detection = detectSteps(content, pilotResponse);
    for (const step of detection.matchedSteps) {
      session.stepResults[step].visited = true;
      session.engagement.completedSteps.add(step);
    }
    if (detection.activeStep) {
      session.currentStep = detection.activeStep;
      session.engagement.activeStep = detection.activeStep;
    }

    // 5. Update doctrine state (ENGINE layer)
    updateDoctrineState(content, pilotResponse, session.doctrineState);

    // 6. Evaluate doctrine rules (ENGINE layer)
    const target = session.scenarioContext.primaryTargetPosition;
    const dcScenario = target ? isDangerClose(target, session.scenarioContext.friendlies) : false;
    const violations = evaluateTransmission(
      content, pilotResponse, session.rules, session.doctrineState, dcScenario
    );

    // 7. Validate step correctness (ENGINE layer)
    for (const step of detection.matchedSteps) {
      const result = validateStep(step, content, pilotResponse, session.doctrineState, violations);
      if (!result.correct) {
        session.stepResults[step].correct = false;
        session.stepResults[step].notes.push(result.note);
      } else if (session.stepResults[step].violations.length === 0) {
        session.stepResults[step].correct = true;
      }
    }

    // 8. Persist violations + pilot transmission (DATA layer)
    const pilotTxId = session.transmissionDao.log(
      session.sessionId, 'pilot', session.aircraft.callsign,
      'jtac', session.jtacCallsign, pilotResponse, session.currentStep
    );
    session.violationDao.logAll(session.sessionId, pilotTxId, violations);

    // 9. Record violations in step results
    for (const v of violations) {
      const sr = session.stepResults[v.casStep];
      if (!sr.violations.includes(v.ruleId)) sr.violations.push(v.ruleId);
      sr.correct = false;
      console.log(`  [DOCTRINE] ${v.severity.toUpperCase()} ${v.ruleId}: ${v.description}`);
    }

    if (detection.matchedSteps.length > 0) {
      console.log(`  [STEP] Matched: ${detection.matchedSteps.join(',')} | Active: ${detection.activeStep ?? session.currentStep}`);
    }

    return {
      content: pilotResponse,
      pilotCallsign: session.aircraft.callsign,
      tokensUsed: 0,
      latency_ms: 0,
      activeStep: detection.activeStep ?? session.currentStep,
      matchedSteps: detection.matchedSteps,
      completedSteps: [...session.engagement.completedSteps],
    };
  } catch (err) {
    console.error('  [COMMS] LLM Error after all retries:', err);
    return buildFailureResponse(session);
  }
}

function handleCommsSend(transmission: TransmissionInput): string | undefined {
  const session = getActiveSession();
  if (!session) return undefined;
  return session.transmissionDao.log(
    transmission.sessionId, transmission.senderRole, transmission.senderCallsign,
    transmission.receiverRole || '', transmission.receiverCallsign || '',
    transmission.content, transmission.casStep || ''
  );
}

export function registerCommsHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.COMMS_JTAC_SEND, (_event, payload: JtacSendPayload) => handleJtacSend(payload));
  ipcMain.handle(IPC_CHANNELS.COMMS_SEND, (_event, transmission: TransmissionInput) => handleCommsSend(transmission));
}
