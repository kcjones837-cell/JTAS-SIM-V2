// ═══════════════════════════════════════════════════════════════
// Session State — re-exports from handlers/session-state
// Kept for backward compatibility with existing IPC handlers
// ═══════════════════════════════════════════════════════════════

export {
  getActiveSession,
  setActiveSession,
  clearActiveSession,
} from '../handlers/session-state';

export type { ActiveSession } from '../handlers/session-state';

export function generateTxId(): string {
  return `tx_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
}
