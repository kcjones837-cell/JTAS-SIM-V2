// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — IPC Handler Orchestrator
// Registers all IPC handlers by category
// ═══════════════════════════════════════════════════════════════

import { AppConfig } from '../config';
import { registerDoctrineHandlers } from './doctrine-handlers';
import { registerSessionHandlers } from './session-handlers';
import { registerCommsHandlers } from './comms-handlers';
import { registerViolationHandlers } from './violation-handlers';
import { registerSnapshotHandlers } from './snapshot-handlers';

export function registerIpcHandlers(config: AppConfig): void {
  registerDoctrineHandlers();
  registerSessionHandlers(config);
  registerCommsHandlers();
  registerViolationHandlers();
  registerSnapshotHandlers();
}
