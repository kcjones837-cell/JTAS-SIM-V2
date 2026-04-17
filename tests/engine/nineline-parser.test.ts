import { describe, it, expect } from 'vitest';
import { parseNineLine } from '../../src/engine/nineline-parser';

describe('nineline-parser', () => {
  it('extracts Line 4 elevation', () => {
    const result = parseNineLine('elevation 2300 feet');
    expect(result.line4_elevation).toMatch(/2300/);
  });

  it('extracts Line 6 MGRS grid', () => {
    const result = parseNineLine('grid 11SNA 156 392');
    expect(result.line6_location).toMatch(/11SNA/);
  });

  it('handles "from your sensor" for Lines 4 and 6', () => {
    const result = parseNineLine('lines 4 and 6 from your sensor');
    expect(result.line4_elevation).toBe('FROM SENSOR');
    expect(result.line6_location).toBe('FROM SENSOR');
  });

  it('extracts neg mark', () => {
    const result = parseNineLine('neg mark');
    expect(result.line7_mark).toBe('NEG MARK');
  });

  it('extracts talk on mark type', () => {
    const result = parseNineLine('talk on');
    expect(result.line7_mark).toBe('TALK ON');
  });

  it('extracts Line 5 target description', () => {
    const result = parseNineLine('technical in the open');
    expect(result.line5_description).toMatch(/technical/i);
  });

  it('extracts friendlies location', () => {
    const result = parseNineLine('nearest friendlies 50m west,');
    expect(result.line8_friendlies).toMatch(/50m west/i);
  });

  it('parses full realistic 9-line', () => {
    const text = 'type 2 BOT guns, lines 1-3 from overhead, elevation 2300ft, technical in the open, 11SNA 156 392, talk on, nearest friendlies 50m west, egress back to overhead 12 block 14';
    const result = parseNineLine(text);
    expect(result.line4_elevation).toBeDefined();
    expect(result.line6_location).toBeDefined();
    expect(result.line5_description).toBeDefined();
    expect(result.line7_mark).toBe('TALK ON');
    expect(result.line8_friendlies).toBeDefined();
    expect(result.line9_egress).toBeDefined();
  });

  it('extracts FAH from remarks', () => {
    const result = parseNineLine('final attack heading 180');
    expect(result.remarks).toMatch(/FAH/i);
  });
});
