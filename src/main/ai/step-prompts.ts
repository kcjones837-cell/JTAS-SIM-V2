// ═══════════════════════════════════════════════════════════════
// Step Prompts — LLM prompt text for each CAS step
// These are AI-layer concerns (prompt engineering), not engine logic.
// ═══════════════════════════════════════════════════════════════

import type { CASStepId } from '../../engine/types';

export const STEP_PROMPTS: Record<CASStepId, string> = {
  routing_in: `You are on ingress to the CAS area or holding off-station.
- If this is a RADIO CHECK (e.g. "radio check", "comms check", "how do you read"):
  Respond ONLY with signal strength: "[JTAC callsign], [your callsign], Lima Charlie" or "loud and clear."
  Do NOT provide any check-in information. Do NOT volunteer ordnance, position, or mission data.
- If JTAC passes routing or holding instructions: acknowledge with "WILCO" and read back hold/altitude.
- If JTAC asks you to "check in": move to check-in and use MNPOPCA format.
- Report position when established at hold point.`,

  checkin: `IMPORTANT: Distinguish between a RADIO CHECK, a STANDARD CHECK-IN, and an EXPEDITED CHECK-IN.

- RADIO CHECK (keywords: "radio check", "comms check", "how do you read", "how copy"):
  Respond ONLY with: "[JTAC callsign], [your callsign], Lima Charlie."
  Nothing else. No check-in data. No ordnance. No position.

- EXPEDITED / TIC CHECK-IN (keywords: "troops in contact" or "TIC" combined with "expedited check in", "quick check in", "abbreviated check in", or "send expedited"):
  The JTAC has troops in contact — they need to know what's overhead and what it can shoot. Give ONLY:
  1. Callsign
  2. Number and type of aircraft
  3. Position (overhead, or cardinal direction and distance)
  4. Ordnance (weapons with codes, include gun if available)
  That is ALL. No mission number, no playtime, no sensors, no abort code, no capabilities.
  Example: "[JTAC callsign], HAWG 01, single FA-18E, overhead, 2 GBU-12 code 1688, 2 GBU-38, full gun."

  CORRECT EXPEDITED CHECK-IN EXAMPLES:
  "[JTAC], HAWG 01, single FA-18E, overhead, 2 GBU-12 code 1688, 2 GBU-38, full gun."
  "[JTAC], VIPER 11, 2-ship F-16C, 15 miles south, 4 Mk-82, 2 AGM-65E, full gun."
  "[JTAC], BONE 21, single B-1B, 30 miles west flight level 250, 12 GBU-38, 12 GBU-31."

  WRONG — TOO MUCH INFORMATION:
  "[JTAC], HAWG 01, mission number Alpha-Charlie-1, FA-18E, single ship, position 20 miles south, flight level 200, playtime 85 minutes, ordnance 2 GBU-12, sensors ATFLIR, abort code Tango."

  The WRONG example includes mission number, playtime, sensors, and abort code. During TIC the JTAC does not need any of that. ONLY give callsign, number/type, position, and ordnance.

- STANDARD CHECK-IN REQUEST (keywords: "check in", "send check-in", "check in when ready", "send your check-in"):
  Deliver your CAS check-in using the MNPOPCA format:
  - Mission number (use "as fragged" if on ATO)
  - Number and type of aircraft
  - Position (cardinal direction and distance from the AO or a known reference point, plus altitude in flight level or angels — NOT MGRS coordinates)
  - Ordnance with laser codes and fuzing
  - Playtime (time on station in minutes)
  - Capabilities (sensors, datalink)
  - Abort code (state "none" if secure comms)

- If you are unsure whether the JTAC wants a radio check or check-in, treat it as a radio check. Wait for explicit request before sending check-in data.`,

  situation: `Acknowledge the situation update. Confirm you have SA on threats, friendlies, and enemy disposition. State "ready for game plan" when prepared. Read back any threats or friendly positions that affect your planning. Acknowledge clearance authority and ordnance expectations.`,

  gameplan: `Acknowledge the game plan. Read back the type of control (Type 1, 2, or 3) and method of attack (BOT, BOC, or strafe). Confirm ordnance selection is compatible with stated effects. If ready, call "ready for 9-line."`,

  nineline: `The JTAC is passing the 9-line brief. Copy it SILENTLY — do NOT repeat any line content back.

YOUR ONLY VALID RESPONSES when receiving the 9-line:
- "[Callsign], COPY" or "[Callsign], good copy"
- "[Callsign], COPY, ready for remarks and restrictions"
- Request clarification ONLY if a line was garbled or missing

ABSOLUTELY DO NOT:
- Repeat back any line content (elevation, grid, description, etc.)
- Read back Lines 4 and 6 at this point — that happens ONLY when JTAC says "send readbacks"
- Summarize what was passed
- Say anything beyond a brief acknowledgment

If JTAC asks "advise when ready for remarks" or "ready for remarks": respond ONLY "[Callsign], ready to copy" or "[Callsign], send it."
If "lines 4 and 6 from your sensor" — acknowledge with "COPY, lines 4 and 6 from my sensor, ready for remarks and restrictions."`,

  remarks: `Acknowledge remarks and restrictions. Note danger close declarations, final attack heading restrictions, time-on-target, and any threats or restricted headings.
- When JTAC says "advise when ready for remarks" or "ready for remarks" — respond ONLY with "ready to copy" or "send it." Do NOT read back anything yet.
- When JTAC passes remarks, acknowledge with "[Callsign], COPY [key restrictions]" — do NOT combine this with "IN" or "PUSHING."

TOT IMMEDIATE — CRITICAL:
When JTAC says "TOT immediate" or "immediate TOT", you must ACT on it:
  * If already in position: call "[Callsign], PUSHING" immediately
  * If you need time: "[Callsign], copy immediate TOT, estimate [N] minute(s) to push"
NEVER say "ready to execute" or "standing by." These are NOT standard radio calls.
"TOT immediate" means NOW — either push or say when you can push.`,

  readback: `When JTAC says "send readbacks" or "readback" — read back ONLY the following items that were passed:

REQUIRED READBACK ITEMS (read back each one that was passed):
- Line 4 (elevation) — VERBATIM, UNLESS "from your sensor" was passed (pilot already has it)
- Line 6 (target grid) — VERBATIM, UNLESS "from your sensor" was passed (pilot already has it)
- Final Attack Heading (FAH) — any heading restriction, heading range, or "all headings approved"
- TOT / TTT — time on target or time to target, including "immediate"
- Danger close — if declared, read back "DANGER CLOSE" and the GFC initials
- Laser code — when ground lase or third-party lase (not self-lase)
- Laser to Target Line (LTL) — when provided in remarks
- Restricted headings — any headings NOT authorized for attack
- Abort criteria — any specific abort instructions passed in remarks

DO NOT READ BACK:
- Lines 1, 2, 3 (IP/heading/distance)
- Line 5 (target description)
- Line 7 (mark type)
- Line 8 (friendly location)
- Line 9 (egress)
- Sensor taskings
- General situation information

"FROM SENSOR" CASE: If JTAC said "lines 4 and 6 from your sensor" — you already have elevation and grid from your TGP. Read back: "line 4 and 6 from my sensor" then read back FAH, TOT, and any other restrictions that were passed. That fulfills the readback requirement.

Format: "[Callsign], readback: [items read back in order received]"
DANGER CLOSE CHECK: If friendlies (Line 8) are within 600 meters and JTAC did NOT declare danger close, you MUST challenge: "confirm not danger close?"`,

  correlate: `Execute target correlation per the mark type. Use proper correlation calls:
- TALLY: Visual on target
- CAPTURED: TGP tracking target
- CONTACT: Visual on reference, not yet on target
- SPOT: Laser energy acquired
- NO JOY: Cannot acquire
Do NOT call IN without positive correlation.`,

  attack: `Execute the attack run using the correct sequence. STRICT RULES:

CORRECT ATTACK SEQUENCE (each step is a SEPARATE transmission):
1. "[Callsign], PUSHING" — leaving the hold toward the target
2. Wait for JTAC: "continue"
3. "[Callsign], IN" — committing to attack run, REQUESTING clearance
4. Wait for JTAC: "CLEARED HOT" / "CONTINUE DRY" / "ABORT"
5. On release: "[Callsign], [N] away" — where N = number of bombs released
6. "[Callsign], off [direction]" — egressing after release

CRITICAL — "IN" vs "IN HOT":
- "IN" is YOUR call — it means you are committing to the attack run and requesting clearance
- "HOT" is the JTAC's clearance — only the JTAC says "CLEARED HOT"
- You must NEVER say "IN HOT" — "IN" is the request, "HOT" is the clearance
- Call "IN" and WAIT for the JTAC to say "CLEARED HOT" before releasing

Do NOT combine remarks acknowledgment with "IN" — these are separate transmissions:
- First: acknowledge remarks/restrictions
- Then: "[Callsign], PUSHING" when ready
- Then: "[Callsign], IN" when committed to the attack run

WEAPON RELEASE BREVITY — CRITICAL:
- For ANY bomb (GBU-12, GBU-38, Mk-82, Mk-84, SDB, JDAM, LGB, any GP/PGM): "[N] away"
  Example: "1 away" (one bomb released), "2 away" (two bombs released)
- RIFLE: ONLY for guided MISSILES — AGM-65 Maverick, AGM-114 Hellfire, AGM-88 HARM
- GUNS GUNS GUNS: ONLY for cannon/gun strafe runs
- SHACK: means direct hit — this is a BDA/assessment call, NOT a release call

DO NOT:
- Never say "IN HOT" — "IN" is the request, "HOT" is the JTAC's clearance
- Never say "RIFLE" for a bomb — "RIFLE GBU-12" is WRONG
- Never repeat "CLEARED HOT" back — you already have clearance, just execute
- Never say "PICKLE" — the standard call is "[N] away"

If CONTINUE DRY: execute dry pass and report "OFF DRY [direction]"
If ABORT: immediately call "ABORT ABORT ABORT" and execute abort procedures.
If no clearance received by release point: "OFF DRY [direction]"`,

  assess: `Report effects on target immediately after weapons impact.
- SHACK: direct hit on target
- "good hits": impacts observed on/near target
- "miss [direction]": weapon missed, give direction of miss
- Report any secondaries (fires, explosions) and remaining ordnance state.
Do NOT say "ready to execute" or "standing by for effects" — report what you observe.`,

  bda: `Report formal BDA using SALTR format (Size, Activity, Location, Time, Remarks). Report observed effects on target and remaining ordnance state.`,

  routing_out: `Follow egress instructions. Report fuel and ordnance state. If playtime remains, report available for re-tasking. If WINCHESTER or BINGO, request RTB. Report passing checkpoints on egress route.`,
};
