import React, { useEffect, useMemo, useState } from 'react';
import type { SimEvent } from '../../shared/event-bus';
import type { DoctrineViolation } from '../../shared/types';
import type { SnapshotData } from '../../shared/ipc';
import { buildSessionSnapshot } from '../snapshot-builder';
import type { SessionSnapshot, Grade, StepNote } from '../snapshot-builder';

interface Props {
  events: SimEvent[];
  sessionId: string | null;
  onReturn: () => void;
  onReviewScenario?: () => void;
}

const GRADE_STYLES: Record<Grade, string> = {
  'GO': 'bg-green-700 text-white',
  'NO-GO': 'bg-red-700 text-white',
  'INCOMPLETE': 'bg-gray-700 text-gray-300',
};

const EMPTY_DATA: SnapshotData = {
  stepResults: {} as SnapshotData['stepResults'],
  violations: [],
};

export function SnapshotScreen({ events, sessionId, onReturn, onReviewScenario }: Props) {
  const [data, setData] = useState<SnapshotData | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    window.api.getSnapshotData(sessionId).then(setData).catch(() => setData(EMPTY_DATA));
  }, [sessionId]);

  const snapshot = useMemo(() => {
    if (!data) return null;
    return buildSessionSnapshot(events, data);
  }, [events, data]);

  if (!snapshot) {
    return <div className="min-h-screen bg-gray-900 p-8 text-gray-400">Loading snapshot…</div>;
  }

  return (
    <div className="h-screen bg-gray-900 p-8 overflow-y-auto">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-blue-400 mb-6 text-center">SESSION SNAPSHOT</h1>
        <SnapshotHeader snapshot={snapshot} />
        <SnapshotViolations violations={snapshot.hardViolations} />
        <SnapshotSustainsImproves sustains={snapshot.sustains} improves={snapshot.improves} />
        <SnapshotStepNotes notes={snapshot.stepNotes} />
        <div className="flex gap-4">
          {onReviewScenario && (
            <button onClick={onReviewScenario}
              className="flex-1 py-3 bg-gray-600 hover:bg-gray-500 text-white font-bold rounded-lg transition-colors">
              Review Scenario
            </button>
          )}
          <button onClick={onReturn}
            className="flex-1 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-colors">
            Return to Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

function SnapshotHeader({ snapshot }: { snapshot: SessionSnapshot }) {
  return (
    <div className="bg-gray-800 rounded-lg p-6 border border-gray-700 mb-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="text-gray-500 text-xs uppercase">Overall Grade</div>
          <div className={`inline-block px-6 py-2 rounded-lg text-2xl font-bold mt-1 ${GRADE_STYLES[snapshot.grade]}`}>
            {snapshot.grade}
          </div>
        </div>
        <div className="text-right">
          <div className="text-gray-500 text-xs uppercase">Score</div>
          <div className="text-4xl font-mono font-bold text-blue-400">{snapshot.score}<span className="text-xl text-gray-500">/100</span></div>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-4 text-center text-sm font-mono">
        <Stat label="Visited" value={`${snapshot.stepsVisited.length}/12`} />
        <Stat label="Correct" value={`${snapshot.stepsCorrect.length}/12`} />
        <Stat label="JTAC TX" value={String(snapshot.jtacTransmissions)} />
        <Stat label="Pilot TX" value={String(snapshot.pilotTransmissions)} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-900 rounded p-3 border border-gray-700">
      <div className="text-gray-500 text-xs uppercase">{label}</div>
      <div className="text-yellow-400 text-xl">{value}</div>
    </div>
  );
}

function SnapshotViolations({ violations }: { violations: DoctrineViolation[] }) {
  if (violations.length === 0) return null;
  return (
    <div className="bg-red-950/40 border border-red-900 rounded-lg p-4 mb-6">
      <h2 className="text-red-400 font-bold mb-2 text-sm uppercase">Hard Requirement Violations</h2>
      <ul className="space-y-1 text-red-200 text-sm font-mono">
        {violations.map((v) => (
          <li key={v.id}>
            • <span className="text-red-300">{v.ruleId}</span> {v.ruleName} — {v.description}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SnapshotSustainsImproves({ sustains, improves }: { sustains: string[]; improves: string[] }) {
  return (
    <div className="grid grid-cols-2 gap-4 mb-6">
      <div className="bg-gray-800 rounded-lg p-4 border border-green-900">
        <h2 className="text-green-400 font-bold mb-2 text-sm uppercase">Sustains</h2>
        <ul className="space-y-1 text-gray-300 text-sm">
          {sustains.map((s, i) => <li key={i}>✓ {s}</li>)}
        </ul>
      </div>
      <div className="bg-gray-800 rounded-lg p-4 border border-yellow-900">
        <h2 className="text-yellow-400 font-bold mb-2 text-sm uppercase">Improves</h2>
        <ul className="space-y-1 text-gray-300 text-sm">
          {improves.map((s, i) => <li key={i}>→ {s}</li>)}
        </ul>
      </div>
    </div>
  );
}

function SnapshotStepNotes({ notes }: { notes: StepNote[] }) {
  return (
    <div className="bg-gray-800 rounded-lg p-4 border border-gray-700 mb-6">
      <h2 className="text-gray-400 font-bold mb-3 text-sm uppercase">Step-by-Step Notes</h2>
      <div className="space-y-1 font-mono text-xs">
        {notes.map(note => <StepNoteRow key={note.step} note={note} />)}
      </div>
    </div>
  );
}

function StepNoteRow({ note }: { note: StepNote }) {
  const colorClass =
    note.status === 'completed' ? 'text-green-400' :
    note.status === 'missing' ? 'text-red-400' :
    'text-gray-500';
  const indicator =
    note.status === 'completed' ? '✓' :
    note.status === 'missing' ? '✗' : '—';
  const detail = !note.visited
    ? 'Not observed this session.'
    : note.correct
      ? 'Executed correctly.'
      : note.notes.join(' • ') || 'Executed but not to doctrine.';
  return (
    <div className="flex items-center gap-3 py-1 border-b border-gray-900 last:border-b-0">
      <span className={`w-4 ${colorClass}`}>{indicator}</span>
      <span className="text-gray-300 w-64">{note.label}</span>
      <span className="flex-1 text-gray-500">{detail}</span>
    </div>
  );
}
