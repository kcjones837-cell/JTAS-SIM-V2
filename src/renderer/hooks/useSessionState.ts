// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Session State Hook
// Owns all state and handlers for an active training session.
// SessionScreen consumes this and renders sub-components.
// ═══════════════════════════════════════════════════════════════

import { useState, useEffect, useCallback } from 'react';
import type { CASStep } from '../../shared/types';
import { STEP_SHORT_LABELS } from '../../shared/stores';
import type { CommsMessage, SessionData } from '../session-types';
import { formatTime } from '../session-types';
import { EMPTY_NINE_LINE, parseNineLineFromText, mergeNineLine } from '../nineline-parser';
import type { NineLineDisplay } from '../nineline-parser';
import { useSessionRecorder } from './useSessionRecorder';

const COMMS_FAILURE_MESSAGE = '[SYSTEM] Communication failure — please re-transmit.';

export interface SessionStateApi {
  messages: CommsMessage[];
  inputValue: string;
  currentStep: CASStep;
  completedSteps: CASStep[];
  isSending: boolean;
  nineLine: NineLineDisplay;
  setInputValue: (value: string) => void;
  handleSend: () => Promise<void>;
  handleStepChange: (step: CASStep) => void;
}

export function useSessionState(session: SessionData): SessionStateApi {
  const [messages, setMessages] = useState<CommsMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [currentStep, setCurrentStep] = useState(session.currentStep);
  const [completedSteps, setCompletedSteps] = useState<CASStep[]>(session.completedSteps ?? []);
  const [isSending, setIsSending] = useState(false);
  const [nineLine, setNineLine] = useState<NineLineDisplay>(EMPTY_NINE_LINE);
  const recorder = useSessionRecorder(session.sessionId);

  const addMessage = useCallback((sender: CommsMessage['sender'], callsign: string, content: string, step: CASStep) => {
    setMessages(prev => [...prev, {
      id: `${sender}_${Date.now()}`,
      timestamp: formatTime(new Date()),
      sender, callsign, content, step,
    }]);
  }, []);

  useEffect(() => {
    const initContent = `${session.aircraft.callsign} is on station, holding at FL150. Contact on TAD frequency.`;
    setMessages([{
      id: 'sys_init', timestamp: formatTime(new Date()), sender: 'system', callsign: 'SYSTEM',
      content: initContent, step: 'routing_in',
    }]);
    recorder.recordSessionStarted();
    recorder.recordSystemMessage(initContent, 'routing_in');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.sessionId]);

  const handleSend = useCallback(async () => {
    const content = inputValue.trim();
    if (!content || isSending) return;

    addMessage('jtac', session.jtacCallsign, content, currentStep);
    recorder.recordJtacTransmission(content, currentStep);

    const parsedLines = parseNineLineFromText(content);
    if (Object.keys(parsedLines).length > 0) {
      setNineLine(prev => mergeNineLine(prev, parsedLines));
    }

    setInputValue('');
    setIsSending(true);
    try {
      await processSendResponse(content, currentStep, session, recorder, setCurrentStep, setCompletedSteps, addMessage);
    } catch (err: unknown) {
      console.error('Communication error:', err);
      addMessage('system', 'SYSTEM', COMMS_FAILURE_MESSAGE, currentStep);
      recorder.recordSystemMessage(COMMS_FAILURE_MESSAGE, currentStep);
    } finally {
      setIsSending(false);
    }
  }, [inputValue, isSending, currentStep, session, recorder, addMessage]);

  const handleStepChange = useCallback((step: CASStep) => {
    if (step !== currentStep) {
      recorder.recordStepChanged(currentStep, step, 'manual');
    }
    setCurrentStep(step);
    window.api.setStep(step);
    addMessage('system', 'SYSTEM', `CAS step advanced to: ${STEP_SHORT_LABELS[step]}`, step);
  }, [currentStep, recorder, addMessage]);

  return {
    messages, inputValue, currentStep, completedSteps, isSending, nineLine,
    setInputValue, handleSend, handleStepChange,
  };
}

// ── Helper kept outside the hook ──

type RecorderApi = ReturnType<typeof useSessionRecorder>;
type AddMessageFn = (sender: CommsMessage['sender'], callsign: string, content: string, step: CASStep) => void;

async function processSendResponse(
  content: string,
  currentStep: CASStep,
  session: SessionData,
  recorder: RecorderApi,
  setCurrentStep: (s: CASStep) => void,
  setCompletedSteps: (fn: (prev: CASStep[]) => CASStep[]) => void,
  addMessage: AddMessageFn,
): Promise<void> {
  const response = await window.api.sendJtacMessage(content, currentStep);

  if (response.matchedSteps.length > 0) {
    recorder.recordStepsVisited(response.matchedSteps);
  }
  setCompletedSteps(() => response.completedSteps);
  if (response.activeStep !== currentStep) {
    recorder.recordStepChanged(currentStep, response.activeStep, 'auto');
    setCurrentStep(response.activeStep);
  }

  const sender = response.error ? 'system' : 'pilot';
  const callsign = response.error ? 'SYSTEM' : response.pilotCallsign;
  addMessage(sender, callsign, response.content, response.activeStep);
  recorder.recordPilotResponse(response.content, response.activeStep, response.error);
}
