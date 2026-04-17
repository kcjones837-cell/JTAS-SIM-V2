// ═══════════════════════════════════════════════════════════════
// Comms Handler — Orchestrates JTAC→Pilot communication flow
// Connects: AI layer, Engine layer, Data layer
// Contains NO business logic — only coordination
// ═══════════════════════════════════════════════════════════════

import { ipcMain, BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { CASStepId, DoctrineState } from '../../engine/types';
import { detectSteps } from '../../engine/step-detector';
import { evaluateTransmission, updateDoctrineState } from '../../engine/doctrine-evaluator';
import { validateStep } from '../../engine/step-validator';
import { isDangerClose } from '../../engine/danger-close';
import { parseNineLine } from '../../engine/nineline-parser';
import type { ActiveSession } from './session-state';
import { getActiveSession } from './session-state';

const LLM_RETRY_DELAY_MS = 2000;
const LLM_MAX_ATTEMPTS = 2;
const LLM_FAILURE_MESSAGE = '[SYSTEM] Pilot transmission lost. Comms degraded — please re-transmit.';

export function registerCommsHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.COMMS_SEND, async (_event, payload) => {
    const session = getActiveSession();
    if (!session) return { content: '[SYSTEM] No active session.', step: 'routing_in', violations: [] };

    const { content } = payload;

    // 1. Log JTAC transmission (DATA layer)
    const jtacTxId = session.transmissionDao.log(
      session.sessionId, 'jtac', session.jtacCallsign,
      'pilot', session.aircraft.callsign, content, session.currentStep
    );

    // 2. Parse 9-line fields from JTAC message (ENGINE layer)
    const nineLineFields = parseNineLine(content);

    // 3. Generate pilot response (AI layer)
    const pilotResponse = await generateWithRetry(session, content);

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
    const dcScenario = isDangerClose(
      session.scenarioContext.primaryTargetPosition!,
      session.scenarioContext.friendlies
    );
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

    // 8. Persist violations (DATA layer)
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
    }

    // 10. Update conversation history
    session.conversationHistory.push(
      { role: 'user', content },
      { role: 'assistant', content: pilotResponse }
    );

    return {
      content: pilotResponse,
      step: session.currentStep,
      matchedSteps: detection.matchedSteps,
      nineLineFields,
      violations: violations.map(v => ({ ruleId: v.ruleId, description: v.description, severity: v.severity })),
    };
  });
}

async function generateWithRetry(session: ActiveSession, jtacMessage: string): Promise<string> {
  for (let attempt = 0; attempt < LLM_MAX_ATTEMPTS; attempt++) {
    try {
      const response = await session.pilotAi.generate(
        jtacMessage, session.currentStep, session.aircraft,
        session.jtacCallsign, session.scenarioContext, session.conversationHistory
      );
      return response;
    } catch (err) {
      console.error(`  [LLM] Attempt ${attempt + 1} failed:`, err);
      if (attempt < LLM_MAX_ATTEMPTS - 1) {
        await new Promise(resolve => setTimeout(resolve, LLM_RETRY_DELAY_MS));
      }
    }
  }
  return LLM_FAILURE_MESSAGE;
}
