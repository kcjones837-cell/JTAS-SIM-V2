// ═══════════════════════════════════════════════════════════════
// Doctrine Evaluator
// Loads the 34 doctrine rules from the DB on session start and
// evaluates each transmission pair against applicable rules.
// ═══════════════════════════════════════════════════════════════

import type { CASStep } from '../../shared/types';
import type { DoctrineRule, DoctrineRuleSet } from '../../shared/ipc';
import { getDoctrineData } from '../db/database';
import type { ActiveSession } from '../ipc/session-state';
import { positionsDistanceMeters } from '../../shared/mgrs-utils';
import { detectDangerCloseDeclaration, detectClearedHot, detectCorrelation } from './transmission-patterns';
import {
  evalInHotCombined, evalReleaseWithoutClearance, evalWrongWeaponBrevity,
  evalMissingDangerClose, evalCorrelationBeforeAttack,
} from './rule-evaluators';

export interface ViolationHit {
  ruleId: string;
  ruleName: string;
  severity: 'hard' | 'soft';
  description: string;
  reference?: string;
  casStep: CASStep;
}

const DANGER_CLOSE_MSD_M = 600;

export class DoctrineEvaluator {
  private rules: DoctrineRule[] = [];
  private rulesById = new Map<string, DoctrineRule>();

  /**
   * Load all 34 doctrine rules from the DB. Called once per session.
   * Soft-fails to an empty rule set so sessions still run without doctrine data.
   */
  load(): void {
    const raw = getDoctrineData('doctrine_rules');
    const rawRules = extractRawRules(raw);
    if (rawRules.length === 0) {
      console.warn('  [DOCTRINE] No rule data in DB — evaluator will run empty.');
      return;
    }
    const all = rawRules.map(normalizeRule);
    this.rules = all;
    this.rulesById = new Map(all.map(r => [r.id, r]));
    console.log(`  [DOCTRINE] Loaded ${all.length} rules (${this.countBy('hard')} hard, ${this.countBy('soft')} soft).`);
  }

  getRule(id: string): DoctrineRule | undefined {
    return this.rulesById.get(id);
  }

  /**
   * Evaluate a single transmission pair against active rules.
   * Also updates session doctrine state (e.g. `clearedHotReceived`).
   */
  evaluate(jtacMsg: string, pilotMsg: string, session: ActiveSession): ViolationHit[] {
    this.updateState(jtacMsg, pilotMsg, session);
    const hits: ViolationHit[] = [];

    evalInHotCombined(pilotMsg, session, hits);
    evalReleaseWithoutClearance(pilotMsg, session, hits);
    evalWrongWeaponBrevity(pilotMsg, session, hits);
    evalMissingDangerClose(jtacMsg, session, this.isDangerClose(session), hits);
    evalCorrelationBeforeAttack(pilotMsg, session, hits);

    return hits;
  }

  /**
   * Post-session evaluation: readback completeness, BDA presence,
   * required-step coverage. Currently stubbed for most soft rules —
   * only the HR-001 readback check is implemented.
   */
  evaluateSession(session: ActiveSession, transcript: string): ViolationHit[] {
    const hits: ViolationHit[] = [];
    this.evalReadbackCompleteness(session, transcript, hits);
    // TODO: implement remaining post-session rules (SR-001..023, HR-002..007)
    // as session-wide checks land. Architecture is in place — add them here.
    return hits;
  }

  private evalReadbackCompleteness(session: ActiveSession, transcript: string, hits: ViolationHit[]): void {
    if (!session.doctrineState.nineLinePassed) return;
    const hasLine4Read = /\bline\s*4\b/i.test(transcript) || /\bfrom\s+my\s+sensor\b/i.test(transcript);
    const hasLine6Read = /\bline\s*6\b/i.test(transcript) || /\bfrom\s+my\s+sensor\b/i.test(transcript);
    if (hasLine4Read && hasLine6Read) return;
    hits.push(this.buildHit('HR-001', 'readback',
      'Pilot did not read back Line 4 and/or Line 6 after 9-line.'));
  }

  private updateState(jtacMsg: string, pilotMsg: string, session: ActiveSession): void {
    const state = session.doctrineState;
    if (detectClearedHot(jtacMsg)) state.clearedHotReceived = true;
    if (detectDangerCloseDeclaration(jtacMsg)) state.dangerCloseDeclared = true;
    if (detectCorrelation(pilotMsg)) state.correlationCalled = true;
    if (/\b9.?line\b|\bline\s*[4-6]\b/i.test(jtacMsg)) state.nineLinePassed = true;
  }

  private isDangerClose(session: ActiveSession): boolean {
    const target = session.scenarioContext.primaryTargetPosition;
    if (!target) return false;
    for (const f of session.scenarioContext.friendlies) {
      const d = positionsDistanceMeters(f.position, target);
      if (d !== null && d < DANGER_CLOSE_MSD_M) return true;
    }
    return false;
  }

  private buildHit(ruleId: string, casStep: CASStep, description: string): ViolationHit {
    const rule = this.rulesById.get(ruleId);
    return {
      ruleId,
      ruleName: rule?.name ?? ruleId,
      severity: rule?.severity ?? 'hard',
      description,
      reference: rule?.reference,
      casStep,
    };
  }

  private countBy(severity: 'hard' | 'soft'): number {
    return this.rules.filter(r =>
      severity === 'hard' ? r.id?.startsWith('HR') : r.id?.startsWith('SR'),
    ).length;
  }
}

type RawRule = DoctrineRule & { severity?: string; jpReference?: string };

/**
 * The doctrine-rules.json ships as a flat array with per-rule `severity`.
 * A future format may switch to `{ hardRequirements, softRequirements }`.
 * Accept both shapes so the evaluator doesn't silently load zero rules.
 */
function extractRawRules(raw: unknown): RawRule[] {
  if (Array.isArray(raw)) return raw as RawRule[];
  if (raw && typeof raw === 'object') {
    const obj = raw as Partial<DoctrineRuleSet>;
    return [...(obj.hardRequirements ?? []), ...(obj.softRequirements ?? [])] as RawRule[];
  }
  return [];
}

function normalizeRule(raw: RawRule): DoctrineRule {
  const sev = (raw.severity ?? '').toString().toLowerCase();
  const normalized: DoctrineRule = {
    id: raw.id,
    name: raw.name,
    description: raw.description,
    reference: raw.reference ?? (raw as { jpReference?: string }).jpReference,
    severity: sev === 'hard' ? 'hard' : sev === 'soft' ? 'soft' : undefined,
  };
  return normalized;
}
