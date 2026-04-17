// ═══════════════════════════════════════════════════════════════
// Pilot AI — builds the system prompt and calls the LLM.
// NO step detection, NO doctrine evaluation, NO danger close logic.
// Those live in src/engine/.
// ═══════════════════════════════════════════════════════════════

import type { CASStepId } from '../../engine/types';
import type { AircraftEntity, OrdnanceLoadout } from '../../shared/types';
import { LLMProvider, LLMMessage, ActorProfile, LLMResponse } from './llm-provider';
import { STEP_PROMPTS } from './step-prompts';
import type { ScenarioContext, ScenarioContextFriendly } from '../scenario/context-builder';

const DANGER_CLOSE_MSD_M = 600;

export class PilotAi {
  private provider: LLMProvider;
  private temperature: number;
  private maxTokens: number;

  constructor(config: { provider: LLMProvider; temperature?: number; maxTokens?: number }) {
    this.provider = config.provider;
    this.temperature = config.temperature ?? 0.3;
    this.maxTokens = config.maxTokens ?? 200;
  }

  async generate(
    jtacMessage: string,
    currentStep: CASStepId,
    aircraft: AircraftEntity,
    jtacCallsign: string,
    scenarioContext: ScenarioContext,
    conversationHistory: LLMMessage[]
  ): Promise<string> {
    const systemPrompt = buildSystemPrompt(currentStep, aircraft, jtacCallsign, scenarioContext);
    const actor: ActorProfile = { role: 'pilot', callsign: aircraft.callsign, platform: aircraft.platform, personality: 'standard' };
    const messages: LLMMessage[] = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory,
      { role: 'user', content: jtacMessage },
    ];
    const response = await this.provider.generate({ messages, temperature: this.temperature, maxTokens: this.maxTokens, actor });
    return response.content;
  }
}

// ── System Prompt Assembly ──

function buildSystemPrompt(
  step: CASStepId,
  aircraft: AircraftEntity,
  jtacCallsign: string,
  ctx: ScenarioContext,
): string {
  const ordnanceSummary = formatOrdnance(aircraft.ordnance);
  const playtime = estimatePlaytime(aircraft.fuel_lbs, aircraft.platform);
  const positionDesc = formatPosition(aircraft);
  const dangerCloseNote = buildDangerClosePromptNote(ctx);
  const tacticalPicture = buildTacticalPicture(ctx);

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

// ── Danger Close Prompt Note ──
// Uses pre-computed distanceToTargetM from the scenario context — no engine import needed.

function buildDangerClosePromptNote(ctx: ScenarioContext): string {
  if (ctx.friendlies.length === 0) return '';
  let nearest: number | null = null;
  for (const f of ctx.friendlies) {
    const d = f.distanceToTargetM;
    if (d != null && (nearest === null || d < nearest)) nearest = d;
  }
  if (nearest === null || nearest >= DANGER_CLOSE_MSD_M) return '';

  return `
DANGER CLOSE AWARENESS:
The nearest friendly position is approximately ${Math.round(nearest)} meters from the target.
This is WITHIN the minimum safe distance (${DANGER_CLOSE_MSD_M}m for most GP munitions).
If the JTAC passes a 9-line and does NOT declare "danger close" in remarks/restrictions,
you MUST challenge: "confirm not danger close?" or "confirm friendlies are beyond ${Math.round(nearest)} meters."
Do NOT release ordnance without danger close acknowledgement when friendlies are this close.

`;
}

// ── Tactical Picture Formatting ──

function buildTacticalPicture(ctx: ScenarioContext): string {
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
  const lines = friendlies.map(f => {
    const loc = (f.distanceToTargetM != null && f.cardinalFromTarget)
      ? `${Math.round(f.distanceToTargetM)}m ${f.cardinalFromTarget} of target`
      : `grid ${f.position.mgrs}`;
    return `- ${f.callsign} (${f.type}) — ${loc}, marking ${f.marking}`;
  });
  return `FRIENDLY FORCES:\n${lines.join('\n')}`;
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
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  const cardinal = dirs[Math.round(((aircraft.heading_deg % 360) + 360) % 360 / 45) % 8];
  return `${altDesc}, heading ${cardinal} (${aircraft.heading_deg} degrees)`;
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
