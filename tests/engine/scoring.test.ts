import { describe, it, expect } from 'vitest';
import { computeScore } from '../../src/engine/scoring';
import { createEmptyStepResults } from '../../src/engine/types';

describe('scoring — grade computation', () => {
  it('empty session returns INCOMPLETE', () => {
    const results = createEmptyStepResults();
    const out = computeScore({ stepResults: results, hardViolationCount: 0, softViolationCount: 0 });
    expect(out.grade).toBe('INCOMPLETE');
  });

  it('all 12 steps visited and correct, no violations = GO', () => {
    const results = createEmptyStepResults();
    for (const step of Object.keys(results) as (keyof typeof results)[]) {
      results[step] = { visited: true, correct: true, violations: [], notes: [] };
    }
    const out = computeScore({ stepResults: results, hardViolationCount: 0, softViolationCount: 0 });
    expect(out.grade).toBe('GO');
    expect(out.score).toBe(100);
  });

  it('any hard violation makes it NO-GO regardless of score', () => {
    const results = createEmptyStepResults();
    for (const step of Object.keys(results) as (keyof typeof results)[]) {
      results[step] = { visited: true, correct: true, violations: [], notes: [] };
    }
    const out = computeScore({ stepResults: results, hardViolationCount: 1, softViolationCount: 0 });
    expect(out.grade).toBe('NO-GO');
  });
});

describe('scoring — score formula', () => {
  it('half steps visited but all correct = 15 completion + 70 correctness = 85', () => {
    const results = createEmptyStepResults();
    const stepIds = Object.keys(results) as (keyof typeof results)[];
    for (let i = 0; i < 6; i++) {
      results[stepIds[i]] = { visited: true, correct: true, violations: [], notes: [] };
    }
    const out = computeScore({ stepResults: results, hardViolationCount: 0, softViolationCount: 0 });
    expect(out.score).toBe(85);
  });

  it('all steps visited but half correct = 30 completion + 35 correctness = 65', () => {
    const results = createEmptyStepResults();
    const stepIds = Object.keys(results) as (keyof typeof results)[];
    for (let i = 0; i < stepIds.length; i++) {
      results[stepIds[i]] = {
        visited: true,
        correct: i < 6,
        violations: [],
        notes: [],
      };
    }
    const out = computeScore({ stepResults: results, hardViolationCount: 0, softViolationCount: 0 });
    expect(out.score).toBe(65);
  });

  it('hard violation subtracts 15 from score', () => {
    const results = createEmptyStepResults();
    for (const step of Object.keys(results) as (keyof typeof results)[]) {
      results[step] = { visited: true, correct: true, violations: [], notes: [] };
    }
    const out = computeScore({ stepResults: results, hardViolationCount: 1, softViolationCount: 0 });
    expect(out.score).toBe(85);
  });

  it('soft violation subtracts 3 from score', () => {
    const results = createEmptyStepResults();
    for (const step of Object.keys(results) as (keyof typeof results)[]) {
      results[step] = { visited: true, correct: true, violations: [], notes: [] };
    }
    const out = computeScore({ stepResults: results, hardViolationCount: 0, softViolationCount: 2 });
    expect(out.score).toBe(94);
  });

  it('score floor is 0, never negative', () => {
    const results = createEmptyStepResults();
    const out = computeScore({ stepResults: results, hardViolationCount: 100, softViolationCount: 0 });
    expect(out.score).toBe(0);
  });
});

describe('scoring — step tracking', () => {
  it('stepsVisited returns only visited steps', () => {
    const results = createEmptyStepResults();
    results.checkin = { visited: true, correct: true, violations: [], notes: [] };
    results.nineline = { visited: true, correct: false, violations: [], notes: [] };
    const out = computeScore({ stepResults: results, hardViolationCount: 0, softViolationCount: 0 });
    expect(out.stepsVisited).toEqual(['checkin', 'nineline']);
  });

  it('stepsCorrect returns only visited+correct steps', () => {
    const results = createEmptyStepResults();
    results.checkin = { visited: true, correct: true, violations: [], notes: [] };
    results.nineline = { visited: true, correct: false, violations: [], notes: [] };
    const out = computeScore({ stepResults: results, hardViolationCount: 0, softViolationCount: 0 });
    expect(out.stepsCorrect).toEqual(['checkin']);
  });

  it('stepsMissing returns required steps not visited', () => {
    const results = createEmptyStepResults();
    results.checkin = { visited: true, correct: true, violations: [], notes: [] };
    const out = computeScore({ stepResults: results, hardViolationCount: 0, softViolationCount: 0 });
    expect(out.stepsMissing).toContain('nineline');
    expect(out.stepsMissing).toContain('attack');
    expect(out.stepsMissing).not.toContain('checkin');
  });
});
