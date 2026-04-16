// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — AI Pilot Response Engine
// Takes JTAC transmissions + CAS step context, generates
// doctrinal radio responses via LLM
// ═══════════════════════════════════════════════════════════════

import { CASStep, AircraftEntity, OrdnanceLoadout } from '../../shared/types';
import { CAS_STEP_ORDER } from '../../shared/stores';
import { LLMProvider, LLMRequest, LLMMessage, ActorProfile, LLMResponse } from './llm-provider';
import { STEP_PROMPTS, STEP_DETECTION } from './cas-step-data';
import { positionsDistanceMeters } from '../../shared/mgrs-utils';
import type { ScenarioContext, ScenarioContextFriendly } from '../scenario/context-builder';

export type { ScenarioContext } from '../scenario/context-builder';

export interface PilotEngineConfig {
  provider: LLMProvider;
  temperature?: number;
  maxTokens?: number;
}

export interface PilotRequest {
  jtacMessage: string;
  currentStep: CASStep;
  aircraft: AircraftEntity;
  jtacCallsign: string;
  conversationHistory?: LLMMessage[];
  scenarioContext?: ScenarioContext;
}

// ── Step Detection ──

const RADIO_CHECK_PATTERNS = [/\bradio\s*check\b/i, /\bcomms?\s*check\b/i, /\bhow\s+do\s+you\s+read\b/i];
const DANGER_CLOSE_MSD_M = 600;

export interface StepDetectionResult {
  matchedSteps: CASStep[];         // ALL steps detected in this exchange
  activeStep: CASStep | null;      // The highest-indexed match = what's happening NOW
}

/**
 * Detect which CAS steps are evidenced by this JTAC/pilot exchange.
 * Uses primary-intent matching to prevent keyword collisions
 * (e.g., "egress" inside a 9-line should not trigger routing_out).
 */
export function detectSteps(
  jtacMessage: string,
  pilotResponse: string,
  _currentStep: CASStep,
): StepDetectionResult {
  if (RADIO_CHECK_PATTERNS.some(p => p.test(jtacMessage))) {
    return { matchedSteps: [], activeStep: null };
  }

  const jtacLower = jtacMessage.toLowerCase();
  const matched: CASStep[] = [];

  // Determine primary intent of the JTAC message (highest confidence first)
  const primaryIntent = detectPrimaryIntent(jtacLower);

  // Match JTAC message — only allow steps compatible with primary intent
  for (let i = 0; i < CAS_STEP_ORDER.length; i++) {
    const step = CAS_STEP_ORDER[i];
    if (primaryIntent && !isCompatibleWithIntent(step, primaryIntent)) continue;
    const detection = STEP_DETECTION[step];
    if (detection.jtacPatterns.some(p => p.test(jtacMessage))) {
      matched.push(step);
    }
  }

  // Match pilot response — no filtering needed, pilot responses are short and unambiguous
  for (let i = 0; i < CAS_STEP_ORDER.length; i++) {
    const step = CAS_STEP_ORDER[i];
    if (matched.includes(step)) continue;
    const detection = STEP_DETECTION[step];
    if (detection.pilotPatterns.some(p => p.test(pilotResponse))) {
      matched.push(step);
    }
  }

  // Active step = highest-indexed match
  let highestIndex = -1;
  for (const step of matched) {
    const idx = CAS_STEP_ORDER.indexOf(step);
    if (idx > highestIndex) highestIndex = idx;
  }
  const activeStep = highestIndex >= 0 ? CAS_STEP_ORDER[highestIndex] : null;

  return { matchedSteps: matched, activeStep };
}

type PrimaryIntent =
  | 'nineline'
  | 'remarks'
  | 'readback'
  | 'attack'
  | 'checkin'
  | 'situation'
  | 'gameplan'
  | 'routing'
  | 'correlate'
  | 'bda'
  | null;

function detectPrimaryIntent(jtacLower: string): PrimaryIntent {
  // Check for 9-line content first — most complex, most keyword collisions
  const has9LineIndicators =
    /\b(9.?line|nine.?line)\b/.test(jtacLower) ||
    /\blines?\s+[1-9]\s+(through|thru|to)\s+[1-9]/.test(jtacLower) ||
    (/\belev(ation)?\s+\d/.test(jtacLower) && /\b\d{2}[a-z]{3}\s*\d{3,5}/i.test(jtacLower));

  if (has9LineIndicators) return 'nineline';
  if (/\bcleared\s+hot\b/.test(jtacLower)) return 'attack';
  if (/\b(send\s+)?read\s*back/.test(jtacLower)) return 'readback';
  if (/\b(good\s+effects|GFC.{0,5}intent\s+met|BDA|battle\s+damage)\b/.test(jtacLower)) return 'bda';
  if (/\b(remarks?|restrictions?|FAH|final\s+attack\s+heading|TOT\b|danger\s+close)\b/.test(jtacLower)) return 'remarks';
  if (/\bgame\s*plan\b/.test(jtacLower)) return 'gameplan';
  if (/\b(situation|sitrep|sit\s*up|FAAT)\b/.test(jtacLower)) return 'situation';
  if (/\b(check\s*in|send\s+(your\s+)?check|TIC|troops\s+in\s+contact|expedited\s+check)\b/.test(jtacLower)) return 'checkin';
  if (/\b(tally|captured|correlat)\b/.test(jtacLower)) return 'correlate';
  if (/\b(push\s+to|proceed\s+to|hold\s+at|routing|egress)\b/.test(jtacLower)) return 'routing';

  return null;
}

function isCompatibleWithIntent(step: CASStep, intent: PrimaryIntent): boolean {
  const COMPATIBLE: Record<string, CASStep[]> = {
    nineline: ['nineline', 'gameplan'],  // GP often combined with 9-line
    remarks: ['remarks'],
    readback: ['readback'],
    attack: ['attack', 'assess'],
    checkin: ['checkin', 'routing_in'],
    situation: ['situation'],
    gameplan: ['gameplan'],
    routing: ['routing_in', 'routing_out'],
    correlate: ['correlate'],
    bda: ['bda', 'assess'],
  };
  const allowed = COMPATIBLE[intent];
  if (!allowed) return true;  // null intent = allow everything
  return allowed.includes(step);
}

// ── Pilot Engine ──

export class PilotEngine {
  private provider: LLMProvider;
  private temperature: number;
  private maxTokens: number;

  constructor(config: PilotEngineConfig) {
    this.provider = config.provider;
    this.temperature = config.temperature ?? 0.3;
    this.maxTokens = config.maxTokens ?? 200;
  }

  async generateResponse(request: PilotRequest): Promise<LLMResponse> {
    const { jtacMessage, currentStep, aircraft, jtacCallsign, conversationHistory, scenarioContext } = request;
    const systemPrompt = buildSystemPrompt(currentStep, aircraft, jtacCallsign, scenarioContext);
    const actor: ActorProfile = { role: 'pilot', callsign: aircraft.callsign, platform: aircraft.platform, personality: 'standard' };
    const messages: LLMMessage[] = [
      { role: 'system', content: systemPrompt },
      ...(conversationHistory || []),
      { role: 'user', content: jtacMessage },
    ];
    return this.provider.generate({ messages, temperature: this.temperature, maxTokens: this.maxTokens, actor });
  }
}

// ── System Prompt Assembly ──

function buildSystemPrompt(
  step: CASStep,
  aircraft: AircraftEntity,
  jtacCallsign: string,
  scenarioContext?: ScenarioContext,
): string {
  const ordnanceSummary = formatOrdnance(aircraft.ordnance);
  const playtime = estimatePlaytime(aircraft.fuel_lbs, aircraft.platform);
  const positionDesc = formatPosition(aircraft);
  const dangerCloseNote = buildDangerCloseNote(scenarioContext);
  const tacticalPicture = buildTacticalPicture(scenarioContext);

  return `You are a military fighter pilot flying as ${aircraft.callsign}, a ${aircraft.platform}.
You are communicating with JTAC ${jtacCallsign} on TAD net during a CAS mission.

AIRCRAFT STATE:
- Callsign: ${aircraft.callsign}
- Platform: ${aircraft.platform} (${aircraft.numAircraft} aircraft)
- Position: ${positionDesc}
- Ordnance: ${ordnanceSummary}
- Sensors: ${aircraft.sensors.join(', ')}
- Fuel: ${aircraft.fuel_lbs} lbs (${playtime} min playtime)
- Status: ${aircraft.status}
${tacticalPicture}
CURRENT CAS STEP: ${step}

STEP-SPECIFIC INSTRUCTIONS:
${STEP_PROMPTS[step]}
${dangerCloseNote}
RADIO DISCIPLINE:
- Begin each transmission with "${jtacCallsign}, ${aircraft.callsign}"
- Use standard brevity codes (WILCO, ROGER, COPY, NEGATIVE, AFFIRM)
- Keep transmissions concise — under 30 words for routine calls
  (check-in may be longer due to MNPOPCA format)
- Use proper prowords: "I say again" for repeats, "how copy" for confirmation requests
- Do NOT use informal language, filler words, or non-standard phrasing
- Report position as direction and distance from a known point (e.g., "20 miles south of the AO, flight level two-zero"), NEVER as grid coordinates
- Respond ONLY with the radio transmission — no narration, no stage directions, no quotes`;
}

function buildTacticalPicture(ctx?: ScenarioContext): string {
  if (!ctx) return '';
  const sections = [
    formatFriendliesSection(ctx.friendlies),
    formatEnemiesSection(ctx),
    formatFscmsSection(ctx),
    formatControlPointsSection(ctx),
  ].filter(s => s.length > 0);
  if (sections.length === 0) return '';
  return `\nTACTICAL PICTURE:\n${sections.join('\n')}\n`;
}

function formatFriendliesSection(friendlies: ScenarioContextFriendly[]): string {
  if (friendlies.length === 0) return '';
  const lines = friendlies.map(formatFriendlyLine);
  return `FRIENDLY FORCES:\n${lines.join('\n')}`;
}

function formatFriendlyLine(f: ScenarioContextFriendly): string {
  const loc = (f.distanceToTargetM != null && f.cardinalFromTarget)
    ? `${Math.round(f.distanceToTargetM)}m ${f.cardinalFromTarget} of target`
    : `grid ${f.position.mgrs}`;
  return `- ${f.callsign} (${f.type}) — ${loc}, marking ${f.marking}`;
}

function formatEnemiesSection(ctx: ScenarioContext): string {
  if (ctx.enemies.length === 0) return '';
  const lines = ctx.enemies.map(e =>
    `- ${e.targetNumber}: ${e.type}, grid ${e.position.mgrs}, ${e.elevation_ft} ft MSL (${e.description})`,
  );
  return `KNOWN TARGETS:\n${lines.join('\n')}`;
}

function formatFscmsSection(ctx: ScenarioContext): string {
  if (ctx.fscms.length === 0) return '';
  const lines = ctx.fscms.map(f => {
    const r = f.restrictions ? ` — ${f.restrictions}` : '';
    return `- ${f.name} (${f.type})${r}`;
  });
  return `FIRE SUPPORT COORDINATION:\n${lines.join('\n')}`;
}

function formatControlPointsSection(ctx: ScenarioContext): string {
  if (ctx.controlPoints.length === 0) return '';
  const lines = ctx.controlPoints.map(cp => `- ${cp.name} (${cp.type})`);
  return `CONTROL POINTS:\n${lines.join('\n')}`;
}

function buildDangerCloseNote(ctx?: ScenarioContext): string {
  if (!ctx?.primaryTargetPosition || ctx.friendlies.length === 0) return '';
  const nearestM = findNearestFriendlyDistance(ctx);
  if (nearestM === null || nearestM >= DANGER_CLOSE_MSD_M) return '';

  return `
DANGER CLOSE AWARENESS:
The nearest friendly position is approximately ${Math.round(nearestM)} meters from the target.
This is WITHIN the minimum safe distance (${DANGER_CLOSE_MSD_M}m for most GP munitions).
If the JTAC passes a 9-line and does NOT declare "danger close" in remarks/restrictions,
you MUST challenge: "confirm not danger close?" or "confirm friendlies are beyond ${Math.round(nearestM)} meters."
Do NOT release ordnance without danger close acknowledgement when friendlies are this close.

`;
}

function findNearestFriendlyDistance(ctx: ScenarioContext): number | null {
  const target = ctx.primaryTargetPosition;
  if (!target) return null;
  let best: number | null = null;
  for (const f of ctx.friendlies) {
    const d = positionsDistanceMeters(f.position, target);
    if (d === null) continue;
    if (best === null || d < best) best = d;
  }
  return best;
}

// ── Formatting Helpers ──

function formatPosition(aircraft: AircraftEntity): string {
  const altFt = aircraft.altitude_ft;
  let altDesc: string;
  if (altFt >= 18000) {
    const fl = Math.round(altFt / 100);
    altDesc = `flight level ${String(fl).split('').join('-')}`;
  } else {
    altDesc = `angels ${Math.round(altFt / 1000)}`;
  }
  return `${altDesc}, heading ${degreesToCardinal(aircraft.heading_deg)} (${aircraft.heading_deg} degrees)`;
}

function formatOrdnance(ordnance: OrdnanceLoadout[]): string {
  const available = ordnance.filter(o => o.status === 'available' || o.status === 'selected');
  if (available.length === 0) return 'WINCHESTER';
  return available.map(o => {
    let desc = `${o.quantity}x ${o.weaponId}`;
    if (o.laserCode) desc += ` (code ${o.laserCode})`;
    if (o.fuzing) desc += ` ${o.fuzing}`;
    return desc;
  }).join(', ');
}

function estimatePlaytime(fuel_lbs: number, platform: string): number {
  const burnRates: Record<string, number> = {
    'FA-18E': 80, 'FA-18F': 85, 'F-16C': 60, 'F-15E': 100, 'A-10C': 40,
    'AV-8B': 65, 'F-35B': 75, 'F-35C': 70, 'AH-64D': 30, 'AH-64E': 30,
  };
  return Math.round((fuel_lbs * 0.8) / (burnRates[platform] || 70));
}

function degreesToCardinal(deg: number): string {
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}
