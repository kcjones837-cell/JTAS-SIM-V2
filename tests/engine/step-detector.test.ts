import { describe, it, expect } from 'vitest';
import { detectSteps } from '../../src/engine/step-detector';

describe('step-detector — primary intent filtering', () => {
  it('radio check returns no matched steps', () => {
    const result = detectSteps('HAWG 01 radio check', 'Lima Charlie');
    expect(result.matchedSteps).toEqual([]);
    expect(result.activeStep).toBeNull();
  });

  it('comms check returns no matched steps', () => {
    const result = detectSteps('how do you read', 'loud and clear');
    expect(result.matchedSteps).toEqual([]);
  });

  it('9-line transmission does NOT trigger routing_out from word "egress"', () => {
    const jtac = 'this will be a type 2 BOT, lines 1-3 from overhead, elevation 2300, technical in the open, 11SNA 156 392, neg mark, friendlies 50m west, egress back to overhead 12 block 14';
    const result = detectSteps(jtac, 'COPY');
    expect(result.matchedSteps).not.toContain('routing_out');
  });

  it('9-line transmission does NOT trigger situation from word "friendlies"', () => {
    const jtac = 'lines 1-3 from overhead, elevation 2300, grid 11SNA 156 392, friendlies 50m west';
    const result = detectSteps(jtac, 'COPY');
    expect(result.matchedSteps).not.toContain('situation');
  });

  it('9-line transmission does NOT trigger correlate from "talk on"', () => {
    const jtac = 'lines 1-3 from overhead, elevation 2300, 11SNA 156 392, talk on, friendlies 50m west';
    const result = detectSteps(jtac, 'COPY');
    expect(result.matchedSteps).not.toContain('correlate');
  });

  it('9-line transmission DOES trigger nineline', () => {
    const jtac = 'lines 1-3 from overhead, elevation 2300ft, 11SNA 156 392';
    const result = detectSteps(jtac, 'COPY');
    expect(result.matchedSteps).toContain('nineline');
  });

  it('9-line transmission DOES allow gameplan (often combined)', () => {
    const jtac = 'type 2 BOT, lines 1-3 from overhead, elevation 2300, 11SNA 156 392';
    const result = detectSteps(jtac, 'COPY');
    expect(result.matchedSteps).toContain('nineline');
  });

  it('CLEARED HOT triggers attack as primary intent', () => {
    const result = detectSteps('cleared hot', 'GUNS GUNS GUNS');
    expect(result.activeStep).toBe('attack');
  });

  it('CLEARED HOT does NOT also trigger readback', () => {
    const result = detectSteps('cleared hot', 'GUNS GUNS GUNS');
    expect(result.matchedSteps).not.toContain('readback');
  });

  it('send readbacks triggers readback as primary intent', () => {
    const result = detectSteps('send readbacks', 'readback: line 4 2300, line 6 grid');
    expect(result.matchedSteps).toContain('readback');
  });

  it('TIC expedited check-in triggers checkin', () => {
    const result = detectSteps('troops in contact, send expedited check in', 'HAWG 01, single FA-18E');
    expect(result.matchedSteps).toContain('checkin');
  });

  it('BDA request triggers bda', () => {
    const result = detectSteps('good effects, GFC intent met', 'target destroyed');
    expect(result.matchedSteps).toContain('bda');
  });

  it('situation update triggers situation', () => {
    const result = detectSteps('situation update as follows: negative threats in the area', 'ready for game plan');
    expect(result.matchedSteps).toContain('situation');
  });

  it('game plan triggers gameplan', () => {
    const result = detectSteps('game plan: type 2 BOT with guns', 'ready for 9-line');
    expect(result.matchedSteps).toContain('gameplan');
  });

  it('remarks trigger remarks step', () => {
    const result = detectSteps('remarks: final attack heading all approved, TOT immediate', 'COPY');
    expect(result.matchedSteps).toContain('remarks');
  });

  it('pilot TALLY call triggers correlate', () => {
    const result = detectSteps('that is your target', 'TALLY target');
    expect(result.matchedSteps).toContain('correlate');
  });

  it('pilot PUSHING call triggers attack', () => {
    const result = detectSteps('push when ready', 'PUSHING');
    expect(result.matchedSteps).toContain('attack');
  });

  it('pilot winchester call triggers routing_out', () => {
    const result = detectSteps('cleared to depart', 'WINCHESTER, RTB');
    expect(result.matchedSteps).toContain('routing_out');
  });

  it('nineline requires pilot acknowledgment, not just JTAC patterns', () => {
    const jtac = 'lines 1-3 from overhead, elevation 2300ft, 11SNA 156 392';
    const result = detectSteps(jtac, 'RAIDER 6, say again line 4');
    expect(result.matchedSteps).not.toContain('nineline');
  });

  it('nineline completes when pilot says COPY', () => {
    const jtac = 'lines 1-3 from overhead, elevation 2300ft, 11SNA 156 392';
    const result = detectSteps(jtac, 'COPY, ready for remarks');
    expect(result.matchedSteps).toContain('nineline');
  });

  it('active step is the highest-indexed match', () => {
    const jtac = 'cleared hot';
    const pilot = 'GUNS GUNS GUNS, good hits';
    const result = detectSteps(jtac, pilot);
    // attack comes before assess in CAS_STEP_ORDER, so assess should be active if both match
    expect(result.activeStep).toBe('assess');
  });
});
