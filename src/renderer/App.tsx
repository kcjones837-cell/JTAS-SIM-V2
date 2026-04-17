import React, { useState, useEffect, useRef } from 'react';
import type { CASStep } from '../shared/types';
import { eventBus } from '../shared/event-bus';
import type { SimEvent } from '../shared/event-bus';
import type { CommsMessage, SessionData } from './session-types';
import type { NineLineDisplay } from './nineline-parser';
import { EMPTY_NINE_LINE } from './nineline-parser';
import { SessionTopBar } from './components/SessionTopBar';
import { CommsPanel } from './components/CommsPanel';
import { StepSelector } from './components/StepSelector';
import { TacticalMap } from './components/TacticalMap';
import { NineLineCard } from './components/NineLineCard';
import { useSessionState } from './hooks/useSessionState';
import { SnapshotScreen } from './components/SnapshotScreen';

type View = 'home' | 'session' | 'snapshot' | 'review';

interface SessionReplayState {
  session: SessionData;
  messages: CommsMessage[];
  completedSteps: CASStep[];
  currentStep: CASStep;
  nineLine: NineLineDisplay;
}

export default function App() {
  const [view, setView] = useState<View>('home');
  const [dbStatus, setDbStatus] = useState<string>('checking...');
  const [categories, setCategories] = useState<string[]>([]);
  const [sessionData, setSessionData] = useState<SessionData | null>(null);
  const [snapshotEvents, setSnapshotEvents] = useState<SimEvent[]>([]);
  const [replayState, setReplayState] = useState<SessionReplayState | null>(null);
  const replayStateRef = useRef<((s: SessionReplayState) => void) | null>(null);

  useEffect(() => {
    window.api.getCategories().then((cats: string[]) => {
      setCategories(cats);
      setDbStatus(`${cats.length} doctrine categories loaded`);
    }).catch((err: unknown) => {
      setDbStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    });
  }, []);

  const handleStartSession = async () => {
    try {
      const result = await window.api.startScenarioSession('basic-cas-01.json');
      setSessionData(result);
      setView('session');
    } catch (err: unknown) {
      setDbStatus(`Session error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const [snapshotSessionId, setSnapshotSessionId] = useState<string | null>(null);

  const handleEndSession = async () => {
    if (sessionData) {
      setSnapshotSessionId(sessionData.sessionId);
      await window.api.endSession(sessionData.sessionId);
    }
    setSnapshotEvents(eventBus.stopRecording());
    setView('snapshot');
  };

  const handleAbort = async () => {
    if (sessionData) await window.api.endSession(sessionData.sessionId);
    eventBus.stopRecording();
    eventBus.clearEventLog();
    setSessionData(null);
    setReplayState(null);
    setSnapshotSessionId(null);
    setView('home');
  };

  const handleReturnHome = () => {
    setSnapshotEvents([]);
    eventBus.clearEventLog();
    setSessionData(null);
    setReplayState(null);
    setSnapshotSessionId(null);
    setView('home');
  };

  if (view === 'home') {
    return <HomeScreen dbStatus={dbStatus} categories={categories} onStartSession={handleStartSession} />;
  }
  if (view === 'session' && sessionData) {
    return (
      <SessionScreen
        session={sessionData}
        onReplayCapture={s => { setReplayState(s); replayStateRef.current = null; }}
        onEnd={handleEndSession}
        onAbort={handleAbort}
      />
    );
  }
  if (view === 'review' && replayState) {
    return (
      <ReviewScreen
        replayState={replayState}
        onBackToSnapshot={() => setView('snapshot')}
        onBackToHome={handleReturnHome}
      />
    );
  }
  return (
    <SnapshotScreen
      events={snapshotEvents}
      sessionId={snapshotSessionId}
      onReturn={handleReturnHome}
      onReviewScenario={replayState ? () => setView('review') : undefined}
    />
  );
}

// ── Home Screen ──

function HomeScreen({ dbStatus, categories, onStartSession }: {
  dbStatus: string; categories: string[]; onStartSession: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-8">
      <div className="max-w-2xl w-full">
        <div className="text-center mb-12">
          <h1 className="text-5xl font-bold text-blue-400 mb-2">JTAC SIMULATOR</h1>
          <p className="text-gray-400 text-lg">AI-Driven Close Air Support Training</p>
          <p className="text-gray-600 text-sm mt-1">v0.1.0 — Phase 1</p>
        </div>
        <div className="bg-gray-800 rounded-lg p-6 mb-8 border border-gray-700">
          <h2 className="text-lg font-semibold text-gray-200 mb-3">System Status</h2>
          <div className="flex items-center gap-2 mb-3">
            <div className={`w-3 h-3 rounded-full ${categories.length > 0 ? 'bg-green-500' : 'bg-red-500'}`} />
            <span className="text-gray-300">Database: {dbStatus}</span>
          </div>
          {categories.length > 0 && (
            <div className="text-sm text-gray-500 grid grid-cols-3 gap-1">
              {categories.map(cat => (
                <span key={cat} className="bg-gray-700 px-2 py-1 rounded text-gray-400">{cat}</span>
              ))}
            </div>
          )}
        </div>
        <button onClick={onStartSession} disabled={categories.length === 0}
          className="w-full py-4 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-bold text-xl rounded-lg transition-colors">
          START TRAINING SESSION
        </button>
        <p className="text-center text-gray-600 text-sm mt-4">UNCLASSIFIED — For Training Use Only</p>
      </div>
    </div>
  );
}

// ── Session Screen ──

function SessionScreen({ session, onEnd, onAbort, onReplayCapture }: {
  session: SessionData; onEnd: () => void; onAbort: () => void;
  onReplayCapture: (s: SessionReplayState) => void;
}) {
  const state = useSessionState(session);
  // Capture replay state on every render so snapshot review has the latest
  useEffect(() => {
    onReplayCapture({
      session, messages: state.messages, completedSteps: state.completedSteps,
      currentStep: state.currentStep, nineLine: state.nineLine,
    });
  });
  return (
    <div className="flex flex-col h-screen bg-gray-900">
      <SessionTopBar session={session} currentStep={state.currentStep} onEnd={onEnd} onAbort={onAbort} />
      <div className="flex flex-1 overflow-hidden">
        <TacticalMap session={session} />
        <div className="w-1/2 flex flex-col">
          <CommsPanel session={session} messages={state.messages} inputValue={state.inputValue}
            isSending={state.isSending} onInputChange={state.setInputValue} onSend={state.handleSend} />
          <div className="h-1/3 flex border-t border-gray-700">
            <div className="w-1/2 border-r border-gray-700 overflow-hidden">
              <StepSelector currentStep={state.currentStep} completedSteps={state.completedSteps} onStepChange={state.handleStepChange} />
            </div>
            <div className="w-1/2 overflow-hidden">
              <NineLineCard nineLine={state.nineLine} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Review Screen (read-only session view) ──

function ReviewScreen({ replayState, onBackToSnapshot, onBackToHome }: {
  replayState: SessionReplayState; onBackToSnapshot: () => void; onBackToHome: () => void;
}) {
  const noop = () => {};
  return (
    <div className="flex flex-col h-screen bg-gray-900">
      <div className="bg-gray-800 border-b border-gray-700 px-4 py-2 flex items-center justify-between">
        <span className="text-blue-400 font-bold">SCENARIO REVIEW (READ-ONLY)</span>
        <div className="flex gap-2">
          <button onClick={onBackToSnapshot} className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-sm">
            Back to Snapshot
          </button>
          <button onClick={onBackToHome} className="px-3 py-1 bg-gray-600 hover:bg-gray-500 text-white rounded text-sm">
            Back to Home
          </button>
        </div>
      </div>
      <div className="flex flex-1 overflow-hidden">
        <TacticalMap session={replayState.session} />
        <div className="w-1/2 flex flex-col">
          <CommsPanel session={replayState.session} messages={replayState.messages} inputValue=""
            isSending={false} onInputChange={noop} onSend={noop} readOnly />
          <div className="h-1/3 flex border-t border-gray-700">
            <div className="w-1/2 border-r border-gray-700 overflow-hidden">
              <StepSelector currentStep={replayState.currentStep} completedSteps={replayState.completedSteps} onStepChange={noop} />
            </div>
            <div className="w-1/2 overflow-hidden">
              <NineLineCard nineLine={replayState.nineLine} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
