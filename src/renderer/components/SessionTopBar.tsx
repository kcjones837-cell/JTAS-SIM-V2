import React from 'react';
import type { CASStep } from '../../shared/types';
import { STEP_SHORT_LABELS } from '../../shared/stores';
import type { SessionData } from '../session-types';

interface Props {
  session: SessionData;
  currentStep: CASStep;
  onEnd: () => void;
  onAbort: () => void;
}

export function SessionTopBar({ session, currentStep, onEnd, onAbort }: Props) {
  return (
    <div className="bg-gray-800 border-b border-gray-700 px-4 py-2 flex items-center justify-between">
      <div className="flex items-center gap-4">
        <span className="text-blue-400 font-bold">JTAC SIM</span>
        <span className="text-green-400 text-sm">● ACTIVE SESSION</span>
        <span className="text-yellow-400 text-sm font-mono">
          Step: {STEP_SHORT_LABELS[currentStep]}
        </span>
        <span className="text-gray-500 text-sm">
          {session.aircraft.callsign} ({session.aircraft.platform})
        </span>
      </div>
      <div className="flex gap-2">
        <button onClick={onEnd} className="px-3 py-1 bg-yellow-600 hover:bg-yellow-500 text-white rounded text-sm">
          End Mission
        </button>
        <button onClick={onAbort} className="px-3 py-1 bg-red-700 hover:bg-red-600 text-white rounded text-sm">
          Abort
        </button>
      </div>
    </div>
  );
}
