// ═══════════════════════════════════════════════════════════════
// 9-Line Parser — extracts 9-line fields from JTAC transmissions
// PURE COMPUTATION. No UI, no database.
// ═══════════════════════════════════════════════════════════════

import type { NineLineData } from './types';

export function parseNineLine(text: string): Partial<NineLineData> {
  const result: Partial<NineLineData> = {};

  // Lines 1-3 grouped
  const lines13 = text.match(/lines?\s+1[\s-](?:through|thru|to|-)?\s*3\s+(?:from\s+)?(?:the\s+)?(\w[\w\s]*?)(?:,|$)/i);
  if (lines13) {
    const cp = lines13[1].trim();
    result.line1_ipBp = cp.toUpperCase();
    result.line2_heading = `FROM ${cp.toUpperCase()}`;
    result.line3_distance = `FROM ${cp.toUpperCase()}`;
  }

  // Line 4 — elevation
  const elev = text.match(/elev(?:ation)?\s+(\d[\d,]*)\s*(?:ft|feet)?/i);
  if (elev) result.line4_elevation = `${elev[1]} ft MSL`;

  // Lines 4 and 6 from sensor
  if (/lines?\s+4\s+(?:and|&)\s+6\s+from\s+(?:your\s+)?sensor/i.test(text)) {
    result.line4_elevation = 'FROM SENSOR';
    result.line6_location = 'FROM SENSOR';
  }

  // Line 5 — target description
  const desc = text.match(/\b(\d+\s*(?:by|x)\s+)?(?:technical|vehicle|truck|compound|building|bunker|mortar|artillery|tank|bmp|btr|personnel|dismount|troops|pax)/i);
  if (desc) result.line5_description = desc[0].trim();

  // Line 6 — MGRS grid
  const grid = text.match(/\b(\d{2}[A-Za-z]{3}\s*\d{3,5}\s*\d{3,5})\b/);
  if (grid && !result.line6_location) result.line6_location = grid[1].toUpperCase().replace(/\s+/g, ' ');

  // Line 7 — mark type
  if (/\bneg(?:ative)?\s*mark\b/i.test(text)) result.line7_mark = 'NEG MARK';
  else if (/\btalk\s*on\b/i.test(text)) result.line7_mark = 'TALK ON';
  else if (/\blaser\b/i.test(text) && /\bmark\b/i.test(text)) result.line7_mark = 'LASER';
  else if (/\bIR\b/.test(text)) result.line7_mark = 'IR';
  else if (/\bWP\b/.test(text)) result.line7_mark = 'WP';
  else if (/\bsmoke\b/i.test(text)) result.line7_mark = 'SMOKE';

  // Line 8 — friendlies
  const friendlies = text.match(/(?:nearest\s+)?friendl(?:y|ies)\s+([\w\s]+?)(?:,|$)/i);
  if (friendlies) result.line8_friendlies = friendlies[1].trim();

  // Line 9 — egress
  const egress = text.match(/egress\s+([\w\s]+?)(?:,|\.|$)/i);
  if (egress) result.line9_egress = egress[1].trim();

  // Remarks
  const fah = text.match(/(?:final\s+attack\s+head(?:ing)?|FAH)\s+([\w\s]+?)(?:,|\.|$)/i);
  if (fah) result.remarks = (result.remarks || '') + `FAH: ${fah[1].trim()}. `;

  return result;
}
