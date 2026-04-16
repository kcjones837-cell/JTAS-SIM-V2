// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Shared Types
// Used by both Electron main process and React renderer
// ═══════════════════════════════════════════════════════════════

// ── Session & Scenario ──

export interface Scenario {
  id: string;
  name: string;
  description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  environment: ScenarioEnvironment;
  jtacCallsign?: string;
  friendlyForces: FriendlyUnit[];
  enemyTargets: EnemyTarget[];
  firingUnits: FiringUnit[];
  aircraft: AircraftEntity[];
  fscms: ActiveFSCM[];
  trainingObjectives: string[];
}

export interface ScenarioEnvironment {
  location: string;
  gridZone: string;
  dateTime: string;
  weather: WeatherConditions;
  illumination: 'day' | 'night_illum' | 'night_nvg';
}

export interface WeatherConditions {
  ceiling_ft: number;
  visibility_nm: number;
  wind_knots: number;
  wind_direction_deg: number;
  temperature_f: number;
}

export interface Session {
  id: string;
  scenarioId: string;
  startTime: string;
  endTime?: string;
  status: 'active' | 'paused' | 'complete' | 'aborted';
  currentStep: CASStep;
  engagements: Engagement[];
  activeEngagementId: string;
  transmissions: Transmission[];
  doctrineViolations: DoctrineViolation[];
  score?: SessionScore;
}

export type EngagementType = 'cas_9line' | 'cas_5line' | 'cff';
export type EngagementResult = 'pending' | 'complete' | 'aborted';

export interface Engagement {
  id: string;
  engagementNumber: number;
  type: EngagementType;
  completedSteps: CASStep[];
  activeStep: CASStep;
  result: EngagementResult;
}

// ── CAS Execution ──

// Canonical 12-step CAS execution flow.
// Steps 1 and 12 are both "Routing/SOF" — distinct keys, same display label.
export type CASStep =
  | 'routing_in'        // 1.  ROUTING/SOF (inbound)
  | 'checkin'           // 2.  CHECK-IN
  | 'situation'         // 3.  SITUATION UPDATE
  | 'gameplan'          // 4.  GAME PLAN
  | 'nineline'          // 5.  9-LINE
  | 'remarks'           // 6.  REMARKS
  | 'readback'          // 7.  READBACKS
  | 'correlate'         // 8.  CORRELATION
  | 'attack'            // 9.  ATTACK
  | 'assess'            // 10. ASSESS
  | 'bda'               // 11. BDA
  | 'routing_out';      // 12. ROUTING/SOF (egress)

export interface NineLine {
  line1_ipBp: string;              // IP/BP, or "N/A" for Type 2/3
  line2_headingOffset: string;     // Heading (IP→target, degrees magnetic) and offset direction (L/R)
  line3_distance: string;          // Distance from IP/BP to target (nautical miles)
  line4_elevation: string;         // Target elevation (ft MSL)
  line5_targetDescription: string; // Target description
  line6_targetLocation: string;    // Target location (8–10 digit MGRS grid)
  line7_markType: MarkType;        // Type of mark / terminal guidance
  line8_friendlyLocation: string;  // Location of friendlies, position and marking
  line9_egress: string;            // Egress direction and control point
  remarks: NineLineRemarks;
}

export interface NineLineRemarks {
  laserCode?: string;              // 4-digit laser code (1111-1788)
  laserToTarget?: string;          // Laser-to-target line (degrees magnetic)
  dangerClose?: DangerCloseInfo;
  timeOnTarget?: string;           // TOT or TTT
  finalAttackHeading?: string;     // FAH restriction
  restrictedHeadings?: string;     // Headings NOT authorized
  threats?: string;                // Known threats in target area
  additionalRemarks?: string;
}

export interface DangerCloseInfo {
  isDangerClose: boolean;
  gfcInitials: string;             // Ground force commander initials
  friendlyDistance_m: number;       // Distance from target to nearest friendly
  friendlyDirection: string;       // Cardinal direction of friendlies from target
}

export type MarkType =
  | 'laser'
  | 'ir_pointer'
  | 'ir_sparkle'
  | 'wp'
  | 'smoke'
  | 'talk_on'
  | 'coordinates_only'
  | 'no_mark';

export type ControlType = 'type1' | 'type2' | 'type3';

export type CorrelationMethod =
  | 'spot'              // Laser energy acquired
  | 'captured'          // TGP tracking target
  | 'tally'             // Visual on target
  | 'contact'           // Visual on reference point (not yet on target)
  | 'looking'           // No acquisition yet
  | 'no_joy';           // Cannot acquire

// ── Entities ──

export interface AircraftEntity {
  id: string;
  callsign: string;
  platform: string;                // e.g., "FA-18E"
  numAircraft: number;
  position: GridPosition;
  altitude_ft: number;
  heading_deg: number;
  speed_ktas: number;
  fuel_lbs: number;
  ordnance: OrdnanceLoadout[];
  sensors: string[];
  capabilities: string[];
  status: 'enroute' | 'holding' | 'ip_inbound' | 'in' | 'off' | 'rtb' | 'winchester';
}

export interface OrdnanceLoadout {
  weaponId: string;
  quantity: number;
  laserCode?: string;
  fuzing?: string;
  status: 'available' | 'selected' | 'expended';
}

export interface FriendlyUnit {
  id: string;
  callsign: string;
  type: string;                    // e.g., "Infantry Platoon", "Mechanized Company"
  position: GridPosition;
  marking: string;                 // How they're marking their position
  status: string;
}

export interface EnemyTarget {
  id: string;
  targetNumber: string;            // e.g., "AB1234"
  type: string;                    // e.g., "Dismounted infantry", "Technical", "T-72"
  description: string;
  position: GridPosition;
  elevation_ft: number;
  size: string;
  activity: string;
  protection: string;
}

export interface FiringUnit {
  id: string;
  callsign: string;
  system: string;                  // e.g., "M777", "M120"
  position: GridPosition;
  altitude_m: number;
  azimuthOfLay_mils: number;
  minQE_mils: number;
  ammo: Record<string, number>;    // ammo type -> quantity
  status: 'operational' | 'degraded' | 'displacing' | 'out_of_action';
}

export interface ActiveFSCM {
  id: string;
  type: 'CFL' | 'FSCL' | 'FFA' | 'NFA' | 'RFA' | 'RFL' | 'ACA' | 'killbox';
  name: string;
  establishedBy: string;
  geometry: FSCMGeometry;
  effective: string;               // DTG
  restrictions?: string;           // For RFA
}

export interface FSCMGeometry {
  type: 'line' | 'area' | 'circle';
  coordinates: GridPosition[];     // Line: 2+ points, Area: polygon, Circle: center
  radius_m?: number;               // For circle type
  minAlt_ft?: number;              // For ACA
  maxAlt_ft?: number;              // For ACA
}

export interface GridPosition {
  mgrs: string;                    // Full MGRS grid (e.g., "38SMB1234567890")
  lat?: number;
  lon?: number;
  alt_m?: number;
}

// ── Communications ──

export interface Transmission {
  id: string;
  timestamp: string;
  sender: ActorRole;
  senderCallsign: string;
  receiver: ActorRole;
  receiverCallsign: string;
  radioNet: RadioNet;
  content: string;
  casStep: CASStep;
  doctrineFlags?: DoctrineFlag[];
}

export type ActorRole = 'jtac' | 'pilot' | 'fdo' | 'gfc' | 'fac_a' | 'instructor';

export type RadioNet = 'tad' | 'fires' | 'ground_tac' | 'guard';

export interface DoctrineFlag {
  ruleId: string;
  severity: 'hard' | 'soft' | 'info';
  message: string;
  reference: string;
}

// ── Doctrine Validation ──

export interface DoctrineViolation {
  id: string;
  timestamp: string;
  transmissionId: string;
  ruleId: string;
  ruleName: string;
  severity: 'hard' | 'soft';
  description: string;
  doctrineReference: string;
  casStep: CASStep;
}

export interface SessionScore {
  overallGrade: 'GO' | 'NO-GO';
  totalScore: number;              // 0-100
  hardRequirementsMet: number;
  hardRequirementsTotal: number;
  softRequirementsMet: number;
  softRequirementsTotal: number;
  stepScores: Record<CASStep, StepScore>;
  sustains: string[];
  improves: string[];
  criticalErrors: string[];
}

export interface StepScore {
  step: CASStep;
  score: number;                   // 0-100
  violations: DoctrineViolation[];
  notes: string[];
}

/**
 * Tri-state step outcome used for scoring.
 * `visited`  — the step occurred during the session (keyword detected).
 * `correct`  — the step met doctrinal requirements when it ran.
 * `violations` — IDs of doctrine rules broken during this step.
 * `notes` — human-readable notes for the debrief.
 */
export interface StepResult {
  visited: boolean;
  correct: boolean;
  violations: string[];
  notes: string[];
}

export type StepResults = Record<CASStep, StepResult>;

// IPC channels and API payload types are in ./ipc.ts
