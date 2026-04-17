import { describe, it, expect } from 'vitest';
import { evaluateTransmission, updateDoctrineState, evaluateSession } from '../../src/engine/doctrine-evaluator';
import { createEmptyDoctrineState } from '../../src/engine/types';
import type { DoctrineRule } from '../../src/engine/types';

const RULES: DoctrineRule[] = [
  { id: 'HR-001', name: 'Readback Required', severity: 'hard', description: 'Pilot must read back Lines 4 and 6.' },
  { id: 'HR-003', name: 'Danger Close Declaration', severity: 'hard', description: 'Danger close must be declared.' },
  { id: 'HR-006', name: 'Attack Sequence', severity: 'hard', description: 'No release without CLEARED HOT.' },
  { id: 'HR-008', name: 'Correlation Required', severity: 'hard', description: 'Must correlate before IN call.' },
];

describe('doctrine-evaluator — HR-006 attack sequence', () => {
  it('IN HOT combined call fires HR-006', () => {
    const state = createEmptyDoctrineState();
    state.correlationCalled = true;
    const hits = evaluateTransmission('continue', 'HAWG 01 IN HOT', RULES, state, false);
    expect(hits.some(h => h.ruleId === 'HR-006' && /IN HOT/i.test(h.description))).toBe(true);
  });

  it('weapon release without CLEARED HOT fires HR-006', () => {
    const state = createEmptyDoctrineState();
    state.correlationCalled = true;
    state.clearedHotReceived = false;
    const hits = evaluateTransmission('continue', 'HAWG 01, 1 away', RULES, state, false);
    expect(hits.some(h => h.ruleId === 'HR-006' && /without receiving CLEARED HOT/i.test(h.description))).toBe(true);
  });

  it('weapon release AFTER CLEARED HOT does not fire HR-006', () => {
    const state = createEmptyDoctrineState();
    state.correlationCalled = true;
    state.clearedHotReceived = true;
    const hits = evaluateTransmission('cleared hot', 'HAWG 01, 1 away', RULES, state, false);
    expect(hits.filter(h => h.ruleId === 'HR-006' && /without receiving CLEARED HOT/i.test(h.description))).toHaveLength(0);
  });

  it('RIFLE used for bomb fires HR-006', () => {
    const state = createEmptyDoctrineState();
    state.correlationCalled = true;
    state.clearedHotReceived = true;
    const hits = evaluateTransmission('cleared hot', 'HAWG 01 RIFLE GBU-12', RULES, state, false);
    expect(hits.some(h => h.ruleId === 'HR-006' && /RIFLE/i.test(h.description))).toBe(true);
  });

  it('GUNS call does not fire RIFLE brevity violation', () => {
    const state = createEmptyDoctrineState();
    state.correlationCalled = true;
    state.clearedHotReceived = true;
    const hits = evaluateTransmission('cleared hot', 'HAWG 01 GUNS GUNS GUNS', RULES, state, false);
    expect(hits.filter(h => /RIFLE/i.test(h.description))).toHaveLength(0);
  });
});

describe('doctrine-evaluator — HR-008 correlation before attack', () => {
  it('IN call without correlation fires HR-008', () => {
    const state = createEmptyDoctrineState();
    state.correlationCalled = false;
    const hits = evaluateTransmission('continue', 'HAWG 01 IN from the north', RULES, state, false);
    expect(hits.some(h => h.ruleId === 'HR-008')).toBe(true);
  });

  it('IN call WITH correlation does not fire HR-008', () => {
    const state = createEmptyDoctrineState();
    state.correlationCalled = true;
    const hits = evaluateTransmission('continue', 'HAWG 01 IN from the north', RULES, state, false);
    expect(hits.filter(h => h.ruleId === 'HR-008')).toHaveLength(0);
  });
});

describe('doctrine-evaluator — HR-003 danger close', () => {
  it('weapon release in DC scenario without declaration fires HR-003', () => {
    const state = createEmptyDoctrineState();
    state.correlationCalled = true;
    state.clearedHotReceived = true;
    state.nineLinePassed = true;
    state.dangerCloseDeclared = false;
    const hits = evaluateTransmission('cleared hot', 'HAWG 01 GUNS GUNS GUNS', RULES, state, true);
    expect(hits.some(h => h.ruleId === 'HR-003')).toBe(true);
  });

  it('weapon release in DC scenario WITH declaration does not fire HR-003', () => {
    const state = createEmptyDoctrineState();
    state.correlationCalled = true;
    state.clearedHotReceived = true;
    state.nineLinePassed = true;
    state.dangerCloseDeclared = true;
    const hits = evaluateTransmission('cleared hot', 'HAWG 01 GUNS GUNS GUNS', RULES, state, true);
    expect(hits.filter(h => h.ruleId === 'HR-003')).toHaveLength(0);
  });

  it('non-DC scenario never fires HR-003', () => {
    const state = createEmptyDoctrineState();
    state.correlationCalled = true;
    state.clearedHotReceived = true;
    state.nineLinePassed = true;
    const hits = evaluateTransmission('cleared hot', 'HAWG 01 GUNS GUNS GUNS', RULES, state, false);
    expect(hits.filter(h => h.ruleId === 'HR-003')).toHaveLength(0);
  });
});

describe('doctrine-evaluator — state updates', () => {
  it('updateDoctrineState sets clearedHotReceived on CLEARED HOT', () => {
    const state = createEmptyDoctrineState();
    updateDoctrineState('HAWG 01 cleared hot', '', state);
    expect(state.clearedHotReceived).toBe(true);
  });

  it('updateDoctrineState sets correlationCalled on TALLY', () => {
    const state = createEmptyDoctrineState();
    updateDoctrineState('that is your target', 'TALLY target', state);
    expect(state.correlationCalled).toBe(true);
  });

  it('updateDoctrineState sets correlationCalled on CAPTURED', () => {
    const state = createEmptyDoctrineState();
    updateDoctrineState('', 'CAPTURED', state);
    expect(state.correlationCalled).toBe(true);
  });

  it('updateDoctrineState sets dangerCloseDeclared on "danger close"', () => {
    const state = createEmptyDoctrineState();
    updateDoctrineState('danger close initials KJ', '', state);
    expect(state.dangerCloseDeclared).toBe(true);
  });

  it('updateDoctrineState sets nineLinePassed when 9-line patterns appear', () => {
    const state = createEmptyDoctrineState();
    updateDoctrineState('lines 1-3 from overhead, elevation 2300', '', state);
    expect(state.nineLinePassed).toBe(true);
  });
});

describe('doctrine-evaluator — session-level readback (HR-001)', () => {
  it('missing Line 4 readback fires HR-001 post-session', () => {
    const state = createEmptyDoctrineState();
    state.nineLinePassed = true;
    const transcript = 'readback: line 6 grid 11SNA 156 392, FAH all approved';
    const hits = evaluateSession(RULES, state, transcript);
    expect(hits.some(h => h.ruleId === 'HR-001')).toBe(true);
  });

  it('both Line 4 and Line 6 read back does not fire HR-001', () => {
    const state = createEmptyDoctrineState();
    state.nineLinePassed = true;
    const transcript = 'readback: line 4 2300 feet, line 6 grid 11SNA 156 392';
    const hits = evaluateSession(RULES, state, transcript);
    expect(hits.filter(h => h.ruleId === 'HR-001')).toHaveLength(0);
  });

  it('"from my sensor" counts as fulfilling Line 4 and 6 readback', () => {
    const state = createEmptyDoctrineState();
    state.nineLinePassed = true;
    const transcript = 'lines 4 and 6 from my sensor, FAH all approved, immediate TOT';
    const hits = evaluateSession(RULES, state, transcript);
    expect(hits.filter(h => h.ruleId === 'HR-001')).toHaveLength(0);
  });

  it('no 9-line passed means no HR-001 check', () => {
    const state = createEmptyDoctrineState();
    state.nineLinePassed = false;
    const hits = evaluateSession(RULES, state, '');
    expect(hits.filter(h => h.ruleId === 'HR-001')).toHaveLength(0);
  });
});
