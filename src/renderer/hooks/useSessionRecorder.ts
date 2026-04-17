// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Session Recorder Hook
// Records all session events to the global event bus so the
// snapshot screen can replay and analyze the training session.
// ═══════════════════════════════════════════════════════════════

import { useEffect, useRef } from 'react';
import { eventBus } from '../../shared/event-bus';
import type { SimEvent } from '../../shared/event-bus';
import type { CASStep } from '../../shared/types';

const SOURCE = 'session-recorder';

interface RecorderApi {
  recordSessionStarted: () => void;
  recordSessionEnded: () => void;
  recordJtacTransmission: (content: string, step: CASStep) => void;
  recordPilotResponse: (content: string, step: CASStep, error?: string) => void;
  recordSystemMessage: (content: string, step: CASStep) => void;
  recordStepChanged: (from: CASStep, to: CASStep, source: 'manual' | 'auto') => void;
  recordStepsVisited: (steps: CASStep[]) => void;
  getRecordedEvents: () => SimEvent[];
}

export function useSessionRecorder(sessionId: string | null): RecorderApi {
  const sessionIdRef = useRef<string | null>(sessionId);
  sessionIdRef.current = sessionId;

  useEffect(() => {
    if (!sessionId) return;
    eventBus.startRecording();
    return () => {
      // Recording stays alive across renders within the same session.
      // The session-end handler is responsible for stopping it.
    };
  }, [sessionId]);

  const emit = (type: SimEvent['type'], data: Record<string, unknown>): void => {
    if (!sessionIdRef.current) return;
    eventBus.emitSimple(type, sessionIdRef.current, SOURCE, data);
  };

  return {
    recordSessionStarted: () => emit('session:started', {}),
    recordSessionEnded: () => emit('session:ended', {}),
    recordJtacTransmission: (content, step) =>
      emit('comms:jtac_transmitted', { content, step }),
    recordPilotResponse: (content, step, error) =>
      emit('comms:pilot_responded', { content, step, error }),
    recordSystemMessage: (content, step) =>
      emit('comms:system_message', { content, step }),
    recordStepChanged: (from, to, source) =>
      emit('step:changed', { from, to, trigger: source }),
    recordStepsVisited: (steps) => {
      for (const step of steps) {
        emit('step:completed', { step });
      }
    },
    getRecordedEvents: () => eventBus.getEventLog(),
  };
}
