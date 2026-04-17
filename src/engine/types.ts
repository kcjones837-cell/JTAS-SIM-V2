// ═══════════════════════════════════════════════════════════════
// Engine Types — used only by pure engine modules
// No imports from main/, renderer/, or shared/
// ═══════════════════════════════════════════════════════════════

export type CASStepId =
  | 'routing_in'
  | 'checkin'
  | 'situation'
  | 'gameplan'
  | 'nineline'
  | 'remarks'
  | 'readback'
  | 'correlate'
  | 'attack'
  | 'assess'
  | 'bda'
  | 'routing_out';

export const CAS_STEP_ORDER: CASStepId[] = [
  'routing_in', 'checkin', 'situation', 'gameplan',
  'nineline', 'remarks', 'readback', 'correlate',
  'attack', 'assess', 'bda', 'routing_out',
];

export interface DoctrineRule {
  id: string;
  name: string;
  description: string;
  reference?: string;
  severity?: 'hard' | 'soft';
}

export interface ViolationHit {
  ruleId: string;
  ruleName: string;
  severity: 'hard' | 'soft';
  description: string;
  reference?: string;
  casStep: CASStepId;
}

export interface StepResult {
  visited: boolean;
  correct: boolean;
  violations: string[];
  notes: string[];
}

export type StepResults = Record<CASStepId, StepResult>;

export interface DoctrineState {
  clearedHotReceived: boolean;
  correlationCalled: boolean;
  inCalledWithoutClearance: boolean;
  weaponReleased: boolean;
  dangerCloseDeclared: boolean;
  restrictionsPassed: string[];
  restrictionsReadBack: string[];
  nineLinePassed: boolean;
}

export interface Position {
  mgrs: string;
  lat?: number;
  lon?: number;
}

export interface FriendlyInfo {
  callsign: string;
  type: string;
  position: Position;
  distanceToTargetM?: number;
  marking: string;
}

export interface EnemyInfo {
  targetNumber: string;
  type: string;
  position: Position;
  elevation_ft: number;
  description: string;
}

export interface StepDetectionResult {
  matchedSteps: CASStepId[];
  activeStep: CASStepId | null;
}

export interface NineLineData {
  line1_ipBp: string;
  line2_heading: string;
  line3_distance: string;
  line4_elevation: string;
  line5_description: string;
  line6_location: string;
  line7_mark: string;
  line8_friendlies: string;
  line9_egress: string;
  remarks: string;
}

export interface ScoringInput {
  stepResults: StepResults;
  hardViolationCount: number;
  softViolationCount: number;
}

export interface ScoringOutput {
  score: number;
  grade: 'GO' | 'NO-GO' | 'INCOMPLETE';
  stepsVisited: CASStepId[];
  stepsCorrect: CASStepId[];
  stepsMissing: CASStepId[];
}

export function createEmptyStepResults(): StepResults {
  const results = {} as StepResults;
  for (const step of CAS_STEP_ORDER) {
    results[step] = { visited: false, correct: false, violations: [], notes: [] };
  }
  return results;
}

export function createEmptyDoctrineState(): DoctrineState {
  return {
    clearedHotReceived: false,
    correlationCalled: false,
    inCalledWithoutClearance: false,
    weaponReleased: false,
    dangerCloseDeclared: false,
    restrictionsPassed: [],
    restrictionsReadBack: [],
    nineLinePassed: false,
  };
}
