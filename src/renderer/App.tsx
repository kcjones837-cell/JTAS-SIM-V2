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
import { DebriefScreen } from './components/DebriefScreen';

type View = 'home' | 'session' | 'debrief' | 'review';

interface SessionSnapshot {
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
  const [debriefEvents, setDebriefEvents] = useState<SimEvent[]>([]);
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  const snapshotRef = useRef<((s: SessionSnapshot) => void) | null>(null);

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

  const [debriefSessionId, setDebriefSessionId] = useState<string | null>(null);

  const handleEndSession = async () => {
    if (sessionData) {
      setDebriefSessionId(sessionData.sessionId);
      await window.api.endSession(sessionData.sessionId);
    }
    setDebriefEvents(eventBus.stopRecording());
    setView('debrief');
  };

  const handleAbort = async () => {
    if (sessionData) await window.api.endSession(sessionData.sessionId);
    eventBus.stopRecording();
    eventBus.clearEventLog();
    setSessionData(null);
    setSnapshot(null);
    setDebriefSessionId(null);
    setView('home');
  };

  const handleReturnHome = () => {
    setDebriefEvents([]);
    eventBus.clearEventLog();
    setSessionData(null);
    setSnapshot(null);
    setDebriefSessionId(null);
    setView('home');
  };

  if (view === 'home') {
    return <HomeScreen dbStatus={dbStatus} categories={categories} onStartSession={handleStartSession} />;
  }
  if (view === 'session' && sessionData) {
    return (
      <SessionScreen
        session={sessionData}
        onEnd={handleEndSession}
        onAbort={handleAbort}
        onSnapshot={s => { setSnapshot(s); snapshotRef.current = null; }}
      />
    );
  }
  if (view === 'review' && snapshot) {
    return (
      <ReviewScreen
        snapshot={snapshot}
        onBackToDebrief={() => setView('debrief')}
        onBackToHome={handleReturnHome}
      />
    );
  }
  return (
    <DebriefScreen
      events={debriefEvents}
      sessionId={debriefSessionId}
      onReturn={handleReturnHome}
      onReviewScenario={snapshot ? () => setView('review') : undefined}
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

function SessionScreen({ session, onEnd, onAbort, onSnapshot }: {
  session: SessionData; onEnd: () => void; onAbort: () => void;
  onSnapshot: (s: SessionSnapshot) => void;
}) {
  const state = useSessionState(session);
  // Snapshot state on every render so debrief review has the latest
  useEffect(() => {
    onSnapshot({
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

function ReviewScreen({ snapshot, onBackToDebrief, onBackToHome }: {
  snapshot: SessionSnapshot; onBackToDebrief: () => void; onBackToHome: () => void;
}) {
  const noop = () => {};
  return (
    <div className="flex flex-col h-screen bg-gray-900">
      <div className="bg-gray-800 border-b border-gray-700 px-4 py-2 flex items-center justify-between">
        <span className="text-blue-400 font-bold">SCENARIO REVIEW (READ-ONLY)</span>
        <div className="flex gap-2">
          <button onClick={onBackToDebrief} className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-sm">
            Back to Debrief
          </button>
          <button onClick={onBackToHome} className="px-3 py-1 bg-gray-600 hover:bg-gray-500 text-white rounded text-sm">
            Back to Home
          </button>
        </div>
      </div>
      <div className="flex flex-1 overflow-hidden">
        <TacticalMap session={snapshot.session} />
        <div className="w-1/2 flex flex-col">
          <CommsPanel session={snapshot.session} messages={snapshot.messages} inputValue=""
            isSending={false} onInputChange={noop} onSend={noop} readOnly />
          <div className="h-1/3 flex border-t border-gray-700">
            <div className="w-1/2 border-r border-gray-700 overflow-hidden">
              <StepSelector currentStep={snapshot.currentStep} completedSteps={snapshot.completedSteps} onStepChange={noop} />
            </div>
            <div className="w-1/2 overflow-hidden">
              <NineLineCard nineLine={snapshot.nineLine} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
