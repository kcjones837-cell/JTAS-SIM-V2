import React from 'react';
import type { CASStep } from '../../shared/types';
import { CAS_STEP_ORDER, STEP_SHORT_LABELS } from '../../shared/stores';

interface Props {
  currentStep: CASStep;
  completedSteps: CASStep[];
  onStepChange: (step: CASStep) => void;
}

export function StepSelector({ currentStep, completedSteps, onStepChange }: Props) {
  return (
    <div className="h-full bg-gray-900 flex flex-col overflow-hidden">
      <div className="bg-gray-800 px-3 py-2 border-b border-gray-700">
        <span className="text-gray-400 text-sm font-semibold">CAS EXECUTION STEPS</span>
      </div>
      <div className="flex-1 overflow-y-auto p-2 grid grid-cols-2 gap-1 auto-rows-min">
        {CAS_STEP_ORDER.map((step, index) => {
          const isActive = step === currentStep;
          const isCompleted = completedSteps.includes(step);
          const style = isActive
            ? 'bg-yellow-600 text-white font-bold'
            : isCompleted
            ? 'bg-green-900 text-green-300 border border-green-700'
            : 'bg-gray-800 text-gray-500 hover:bg-gray-700';
          const indicator = isCompleted ? '✓' : ' ';
          return (
            <button
              key={step}
              onClick={() => onStepChange(step)}
              className={`px-2 py-1.5 rounded text-xs font-mono text-left transition-colors ${style}`}
            >
              <span className="text-gray-500 mr-1">{index + 1}.</span>
              {isCompleted && <span className="text-green-400 mr-1">{indicator}</span>}
              {STEP_SHORT_LABELS[step]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
