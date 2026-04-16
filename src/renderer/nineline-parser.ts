// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — 9-Line Brief Parser
// Best-effort extraction of 9-line fields from free-text JTAC
// transmissions for the kneeboard NineLineCard component.
// ═══════════════════════════════════════════════════════════════

export interface NineLineDisplay {
  line1: string;  // IP/BP
  line2: string;  // Heading (offset)
  line3: string;  // Distance from IP/BP
  line4: string;  // Target elevation
  line5: string;  // Target description
  line6: string;  // Target location (MGRS)
  line7: string;  // Type of mark / laser code
  line8: string;  // Location of friendlies
  line9: string;  // Egress
  remarks: string;
}

export const EMPTY_NINE_LINE: NineLineDisplay = {
  line1: '', line2: '', line3: '', line4: '', line5: '',
  line6: '', line7: '', line8: '', line9: '', remarks: '',
};

// ── Explicit "line N" extractors ──
// Match "line 4 elevation 2340" or "line 6: 11SNA 156 392"

interface LinePattern {
  field: keyof NineLineDisplay;
  pattern: RegExp;
}

const EXPLICIT_LINE_PATTERNS: LinePattern[] = [
  { field: 'line1', pattern: /\bline\s*1\s*[:.,-]?\s*([^,\n]*?)(?=\s*\bline\s*[2-9]\b|\s*\bremarks?\b|$)/i },
  { field: 'line2', pattern: /\bline\s*2\s*[:.,-]?\s*([^,\n]*?)(?=\s*\bline\s*[3-9]\b|\s*\bremarks?\b|$)/i },
  { field: 'line3', pattern: /\bline\s*3\s*[:.,-]?\s*([^,\n]*?)(?=\s*\bline\s*[4-9]\b|\s*\bremarks?\b|$)/i },
  { field: 'line4', pattern: /\bline\s*4\s*[:.,-]?\s*([^,\n]*?)(?=\s*\bline\s*[5-9]\b|\s*\bremarks?\b|$)/i },
  { field: 'line5', pattern: /\bline\s*5\s*[:.,-]?\s*([^,\n]*?)(?=\s*\bline\s*[6-9]\b|\s*\bremarks?\b|$)/i },
  { field: 'line6', pattern: /\bline\s*6\s*[:.,-]?\s*([^,\n]*?)(?=\s*\bline\s*[7-9]\b|\s*\bremarks?\b|$)/i },
  { field: 'line7', pattern: /\bline\s*7\s*[:.,-]?\s*([^,\n]*?)(?=\s*\bline\s*[8-9]\b|\s*\bremarks?\b|$)/i },
  { field: 'line8', pattern: /\bline\s*8\s*[:.,-]?\s*([^,\n]*?)(?=\s*\bline\s*9\b|\s*\bremarks?\b|$)/i },
  { field: 'line9', pattern: /\bline\s*9\s*[:.,-]?\s*([^,\n]*?)(?=\s*\bremarks?\b|$)/i },
  { field: 'remarks', pattern: /\bremarks?\s*[:.,-]?\s*(.*?)$/i },
];

// ── Natural-language extractors ──
// These run when explicit "line N" prefixes aren't present.

const ELEVATION_PATTERN = /\belev(?:ation)?\s*[:.,-]?\s*(\d{2,5})\s*(?:ft|feet|msl)?/i;
// Case-insensitive MGRS: "11SNA 156 392" or "11sna156 392" or "11SNA15603920"
const MGRS_PATTERN = /\b(\d{1,2}[A-Za-z]{3}\s*\d{2,5}\s*\d{2,5})\b/;
const TARGET_DESC_KEYWORDS = /\b(technical|tank|truck|infantry|dismount|building|vehicle|bunker|BTR|BMP|T-?\d{2}|DShK|ZSU|MRL|artillery|mortar|trench|fighting position)\b/i;
const MARK_KEYWORDS = /\b(laser(?:\s+code\s+\d{4})?|IR\s+pointer|sparkle|WP|smoke|talk[\s-]?on|VS-?17)\b/i;
// "nearest friendlies SW 900m" or "friendlies are 200m south"
const FRIENDLY_PATTERN = /\b(?:nearest\s+)?friendl(?:y|ies)\s+(?:are\s+)?(\w+\s+\d+\s*m(?:eters)?)/i;
const FRIENDLY_DIRECTION = /\bfriendl(?:y|ies)\s+(?:are\s+)?([^,\n.]{3,40})/i;
const EGRESS_KEYWORDS = /\begress\s+([^,\n.]+)/i;
// "lines 1-3 delta 8" or "lines 1 through 3 alpha"
const LINES_RANGE_PATTERN = /\blines?\s+(\d)\s*(?:through|thru|to|-)\s*(\d)\s*[:.,-]?\s*([^,\n]+?)(?=\s*\bline|\s*\belev|\s*\bremark|$)/i;
// "IP delta 8" or "BP alpha"
const IP_BP_PATTERN = /\b(?:IP|BP)\s+([A-Za-z][A-Za-z0-9\s]{1,20}?)(?=\s*[,.]|\s*\bheading|\s*\bline|\s*$)/i;
// "heading 090" or "inbound heading west"
const HEADING_PATTERN = /\bheading\s+(\d{3}|north|south|east|west|[NS][EW]?)\b/i;
// "5 miles" or "8 nm" or "3.5 nautical"
const DISTANCE_PATTERN = /\b(\d+(?:\.\d+)?)\s*(?:miles?|nm|nautical\s*miles?|km)\b/i;
// "lines 1-3 from the overhead" or "lines 1 through 3 from the overhead"
const LINES_FROM_OVERHEAD = /\blines?\s+1\s*(?:through|thru|to|-)\s*3\s+from\s+(?:the\s+)?overhead\b/i;
// "lines 1-3 [control point name]" — e.g. "lines 1 through 3 delta 8"
const LINES_123_CP = /\blines?\s+1\s*(?:through|thru|to|-)\s*3\s+([A-Za-z][A-Za-z0-9\s]{1,20}?)(?=\s*[,.]|\s*\bline|\s*$)/i;
// "lines 4 and 6 from your sensor" or "lines 4 and 6 from sensor"
const LINES_FROM_SENSOR = /\blines?\s+4\s+and\s+6\s+from\s+(?:your\s+)?sensor\b/i;
// "neg mark" or "negative mark"
const NEG_MARK_PATTERN = /\b(?:neg(?:ative)?)\s+mark\b/i;

// Remarks-style elements
const REMARKS_FAH = /\b(?:FAH|final\s+attack\s+heading)\s*[:.,-]?\s*([^,\n]+?)(?=\s*\b(?:TOT|TTT|laser|line|remark|danger|threat|$))/i;
const REMARKS_TOT = /\b(?:TOT|TTT|time\s+on\s+target)\s*[:.,-]?\s*([^,\n]+?)(?=\s*\b(?:FAH|laser|line|remark|danger|threat|$))/i;
const REMARKS_DANGER_CLOSE = /\bdanger\s+close\b[^,\n]*/i;
const REMARKS_LASER = /\blaser\s+code\s+(\d{4})/i;
const REMARKS_THREATS = /\bthreats?\s*[:.,-]?\s*([^,\n]+?)(?=\s*\bline|\s*\bremark|$)/i;

/**
 * Parse a JTAC transmission and extract any 9-line fields it contains.
 * Returns a partial update — only fields detected. Caller merges with state.
 */
export function parseNineLineFromText(text: string): Partial<NineLineDisplay> {
  const update: Partial<NineLineDisplay> = {};
  applySpecialGroupPatterns(text, update);
  applyExplicitLinePatterns(text, update);
  applyLineRangePattern(text, update);
  applyNaturalLanguagePatterns(text, update);
  applyRemarksPatterns(text, update);
  return update;
}

function applySpecialGroupPatterns(text: string, update: Partial<NineLineDisplay>): void {
  // "lines 1-3 from the overhead"
  if (LINES_FROM_OVERHEAD.test(text)) {
    if (!update.line1) update.line1 = 'FROM THE OVERHEAD';
    if (!update.line2) update.line2 = 'FROM THE OVERHEAD';
    if (!update.line3) update.line3 = 'FROM THE OVERHEAD';
  }
  // "lines 1-3 [control point]" e.g. "lines 1 through 3 delta 8"
  if (!update.line1) {
    const cpMatch = text.match(LINES_123_CP);
    if (cpMatch) {
      const cp = cpMatch[1].trim().toUpperCase();
      if (!update.line1) update.line1 = cp;
      if (!update.line2) update.line2 = `FROM ${cp}`;
      if (!update.line3) update.line3 = `FROM ${cp}`;
    }
  }
  // "lines 4 and 6 from your sensor" / "from sensor"
  if (LINES_FROM_SENSOR.test(text)) {
    if (!update.line4) update.line4 = 'FROM SENSOR';
    if (!update.line6) update.line6 = 'FROM SENSOR';
  }
  // "neg mark" / "negative mark"
  if (NEG_MARK_PATTERN.test(text)) {
    if (!update.line7) update.line7 = 'NEG MARK';
  }
}

function applyExplicitLinePatterns(text: string, update: Partial<NineLineDisplay>): void {
  for (const { field, pattern } of EXPLICIT_LINE_PATTERNS) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const value = match[1].trim();
      if (value.length > 0) update[field] = value;
    }
  }
}

function applyLineRangePattern(text: string, update: Partial<NineLineDisplay>): void {
  const m = text.match(LINES_RANGE_PATTERN);
  if (!m) return;
  const start = parseInt(m[1], 10);
  const end = parseInt(m[2], 10);
  const value = m[3].trim();
  if (!value || isNaN(start) || isNaN(end)) return;
  for (let n = start; n <= end && n <= 9; n++) {
    const field = `line${n}` as keyof NineLineDisplay;
    if (!update[field]) update[field] = value;
  }
}

function applyNaturalLanguagePatterns(text: string, update: Partial<NineLineDisplay>): void {
  // Line 1: IP/BP (explicit "IP delta 8")
  if (!update.line1) {
    const ipbp = text.match(IP_BP_PATTERN);
    if (ipbp) update.line1 = ipbp[0].trim().toUpperCase();
  }
  // Line 2: Heading
  if (!update.line2) {
    const hdg = text.match(HEADING_PATTERN);
    if (hdg) update.line2 = hdg[0].trim();
  }
  // Line 3: Distance
  if (!update.line3) {
    const dist = text.match(DISTANCE_PATTERN);
    if (dist) update.line3 = dist[0].trim();
  }
  // Line 4: Target elevation
  if (!update.line4) {
    const elev = text.match(ELEVATION_PATTERN);
    if (elev) update.line4 = `${elev[1]} ft MSL`;
  }
  // Line 5: Target description
  if (!update.line5) {
    const desc = text.match(TARGET_DESC_KEYWORDS);
    if (desc) update.line5 = desc[0];
  }
  // Line 6: Target location (MGRS) — case insensitive
  if (!update.line6) {
    const mgrs = text.match(MGRS_PATTERN);
    if (mgrs) update.line6 = mgrs[1].replace(/\s+/g, ' ').trim().toUpperCase();
  }
  // Line 7: Mark type / laser
  if (!update.line7) {
    const mark = text.match(MARK_KEYWORDS);
    if (mark) update.line7 = mark[0];
  }
  // Line 8: Friendlies — try specific "SW 900m" first, then generic direction
  if (!update.line8) {
    const specific = text.match(FRIENDLY_PATTERN);
    if (specific) {
      update.line8 = specific[1].trim();
    } else {
      const generic = text.match(FRIENDLY_DIRECTION);
      if (generic) update.line8 = generic[1].trim();
    }
  }
  // Line 9: Egress
  if (!update.line9) {
    const egress = text.match(EGRESS_KEYWORDS);
    if (egress) update.line9 = egress[1].trim();
  }
}

function applyRemarksPatterns(text: string, update: Partial<NineLineDisplay>): void {
  if (update.remarks) return;
  const parts: string[] = [];
  const fah = text.match(REMARKS_FAH);
  if (fah) parts.push(`FAH ${fah[1].trim()}`);
  const tot = text.match(REMARKS_TOT);
  if (tot) parts.push(`TOT ${tot[1].trim()}`);
  if (REMARKS_DANGER_CLOSE.test(text)) parts.push(REMARKS_DANGER_CLOSE.exec(text)?.[0] ?? 'danger close');
  const laser = text.match(REMARKS_LASER);
  if (laser) parts.push(`laser code ${laser[1]}`);
  const threats = text.match(REMARKS_THREATS);
  if (threats) parts.push(`threats: ${threats[1].trim()}`);
  if (parts.length > 0) update.remarks = parts.join('; ');
}

export function mergeNineLine(existing: NineLineDisplay, update: Partial<NineLineDisplay>): NineLineDisplay {
  return { ...existing, ...update };
}
