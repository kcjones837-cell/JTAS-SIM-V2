// ═══════════════════════════════════════════════════════════════
// Step Detector — determines which CAS steps are evidenced
// by a JTAC/pilot exchange. Pure pattern matching.
// No imports except engine types.
// ═══════════════════════════════════════════════════════════════

import type { CASStepId, StepDetectionResult } from './types';
import { CAS_STEP_ORDER } from './types';

const RADIO_CHECK_PATTERNS = [
  /\bradio\s*check\b/i,
  /\bcomms?\s*check\b/i,
  /\bhow\s+do\s+you\s+read\b/i,
];

interface StepPatterns {
  jtac: RegExp[];
  pilot: RegExp[];
}

const PATTERNS: Record<CASStepId, StepPatterns> = {
  routing_in: {
    jtac: [/\bpush\s+to\b/i, /\bproceed\s+to\b/i, /\bhold\s+at\b/i, /\bblock\s+\d/i, /\bflight\s+level\s+\d/i, /\brouting\b/i],
    pilot: [/\bestablished\b/i, /\bWILCO\b/i],
  },
  checkin: {
    jtac: [/\bcheck\s*in\b/i, /\bsend\s+(your\s+)?check/i, /\bTIC\b/, /\btroops\s+in\s+contact\b/i, /\bexpedited\s+check/i],
    pilot: [/\bmission\s+(number|#)/i, /\bas\s+fragged\b/i, /\bplaytime\b/i, /\babort\s+code\b/i, /\bGBU-?\d+\b/i, /\bAGM-?\d+\b/i],
  },
  situation: {
    jtac: [/\bsituation\b/i, /\bsit\s*up\b/i, /\bsitrep\b/i, /\bthreat[s]?\b/i, /\bFAAT\b/i],
    pilot: [/\bready\s+for\s+game\s*plan\b/i, /\bcopy\s+(threat|friendly|sit)/i],
  },
  gameplan: {
    jtac: [/\bgame\s*plan\b/i, /\btype\s*[123]\b/i, /\bt[123]\b/i, /\bBOT\b/, /\bBOC\b/],
    pilot: [/\bready\s+(for|to\s+copy)\s+(9.?line|nine.?line)\b/i],
  },
  nineline: {
    jtac: [/\bline\s*[1-9]\b/i, /\blines?\s+[1-9](?:\s+(through|thru|to)\s+[1-9])?/i, /\b9.?line\b/i, /\bnine.?line\b/i, /\belev(ation)?\s+\d/i, /\b\d{2}[A-Z]{3}\s*\d{3,5}\s*\d{3,5}/i],
    pilot: [/\bcopy\s+9.?line\b/i, /\bgood\s+copy\b/i, /\bready\s+to\s+copy\b/i, /\bcopy\b/i],
  },
  remarks: {
    jtac: [/\bremarks?\b/i, /\brestrictions?\b/i, /\bFAH\b/i, /\bfinal\s+attack\s+heading\b/i, /\bTOT\b/i, /\bdanger\s+close\b/i],
    pilot: [],
  },
  readback: {
    jtac: [/\bread\s*back\b/i, /\bsend\s+readback/i, /\bgood\s+readback/i],
    pilot: [/\breadback\b/i, /\bcopy\s+(?:all\s+)?(?:FAH|final\s+attack)/i, /\bcopy\s+(?:immediate\s+)?TOT\b/i, /\bfrom\s+my\s+sensor\b/i],
  },
  correlate: {
    jtac: [/\bcorrelat/i, /\btalk\s*on\b/i, /\bsparkle\b/i, /\blaser\s+on\b/i],
    pilot: [/\btally\b/i, /\bcaptured\b/i, /\bspot\b/i, /\bno\s+joy\b/i],
  },
  attack: {
    jtac: [/\bcleared\s+hot\b/i, /\bcontinue\s+dry\b/i, /\babort\b/i, /\bpush\s+when\s+ready\b/i, /\bcleared\s+to\s+engage\b/i],
    pilot: [/\bpushing\b/i, /\bIP\s+inbound\b/i, /\bin\s+from\b/i, /\bguns\b/i, /\b\d+\s+away\b/i, /\boff\s+(north|south|east|west|target|dry)\b/i],
  },
  assess: {
    jtac: [/\beffects\b/i, /\bgood\s+hits\b/i, /\bshack\b/i],
    pilot: [/\bsplash\b/i, /\bshack\b/i, /\bhits\b/i, /\bsecondaries\b/i, /\bimpact\b/i],
  },
  bda: {
    jtac: [/\bBDA\b/i, /\bbattle\s+damage\b/i, /\bgood\s+effects\b/i, /\bGFC.{0,5}intent\s+met\b/i, /\btarget\s+destroyed\b/i],
    pilot: [/\bBDA\b/i, /\btarget\s+destroyed\b/i, /\btarget\s+neutralized\b/i],
  },
  routing_out: {
    jtac: [/\bRTB\b/i, /\bcleared\s+to\s+depart\b/i],
    pilot: [/\bwinchester\b/i, /\bbingo\b/i, /\bRTB\b/i, /\bdeparting\b/i],
  },
};

// ── Primary Intent Detection ──

type PrimaryIntent = CASStepId | null;

function detectPrimaryIntent(jtacLower: string): PrimaryIntent {
  const has9LineIndicators =
    /\b(9.?line|nine.?line)\b/.test(jtacLower) ||
    /\blines?\s+[1-9]\s+(through|thru|to)\s+[1-9]/.test(jtacLower) ||
    (/\belev(ation)?\s+\d/.test(jtacLower) && /\b\d{2}[a-z]{3}\s*\d{3,5}/i.test(jtacLower));

  if (has9LineIndicators) return 'nineline';
  if (/\bcleared\s+hot\b/.test(jtacLower)) return 'attack';
  if (/\b(send\s+)?read\s*back/.test(jtacLower)) return 'readback';
  if (/\b(good\s+effects|GFC.{0,5}intent\s+met|BDA|battle\s+damage)\b/i.test(jtacLower)) return 'bda';
  if (/\b(remarks?|restrictions?|FAH|final\s+attack\s+heading|danger\s+close)\b/i.test(jtacLower)) return 'remarks';
  if (/\bTOT\b/.test(jtacLower) && !/\b(9.?line|line\s*[1-9])\b/i.test(jtacLower)) return 'remarks';
  if (/\bgame\s*plan\b/.test(jtacLower)) return 'gameplan';
  if (/\b(situation|sitrep|sit\s*up|FAAT)\b/i.test(jtacLower)) return 'situation';
  if (/\b(check\s*in|send\s+(your\s+)?check|troops\s+in\s+contact|expedited\s+check)\b/i.test(jtacLower)) return 'checkin';
  if (/\b(tally|captured|correlat)\b/i.test(jtacLower)) return 'correlate';
  if (/\b(push\s+to|proceed\s+to|hold\s+at|egress)\b/i.test(jtacLower)) return 'routing_in';

  return null;
}

const COMPATIBLE: Record<CASStepId, CASStepId[]> = {
  routing_in: ['routing_in', 'routing_out'],
  checkin: ['checkin', 'routing_in'],
  situation: ['situation'],
  gameplan: ['gameplan'],
  nineline: ['nineline', 'gameplan'],
  remarks: ['remarks'],
  readback: ['readback'],
  correlate: ['correlate'],
  attack: ['attack', 'assess'],
  assess: ['assess', 'bda'],
  bda: ['bda', 'assess'],
  routing_out: ['routing_in', 'routing_out'],
};

// ── Public API ──

export function detectSteps(
  jtacMessage: string,
  pilotResponse: string
): StepDetectionResult {
  if (RADIO_CHECK_PATTERNS.some(p => p.test(jtacMessage))) {
    return { matchedSteps: [], activeStep: null };
  }

  const jtacLower = jtacMessage.toLowerCase();
  const primaryIntent = detectPrimaryIntent(jtacLower);
  const matched: CASStepId[] = [];

  // Match JTAC — filter by primary intent
  for (const step of CAS_STEP_ORDER) {
    if (primaryIntent && !COMPATIBLE[primaryIntent].includes(step)) continue;
    const pat = PATTERNS[step];
    const jtacMatch = pat.jtac.some(p => p.test(jtacMessage));

    // Special case: nineline requires BOTH jtac AND pilot match
    if (step === 'nineline' && jtacMatch) {
      const pilotMatch = pat.pilot.some(p => p.test(pilotResponse));
      if (pilotMatch) matched.push(step);
      continue;
    }

    if (jtacMatch) {
      matched.push(step);
    }
  }

  // Match pilot — no filtering, pilot responses are short and unambiguous
  for (const step of CAS_STEP_ORDER) {
    if (matched.includes(step)) continue;
    if (step === 'nineline') continue;
    if (PATTERNS[step].pilot.some(p => p.test(pilotResponse))) {
      matched.push(step);
    }
  }

  let highestIndex = -1;
  for (const step of matched) {
    const idx = CAS_STEP_ORDER.indexOf(step);
    if (idx > highestIndex) highestIndex = idx;
  }

  return {
    matchedSteps: matched,
    activeStep: highestIndex >= 0 ? CAS_STEP_ORDER[highestIndex] : null,
  };
}
