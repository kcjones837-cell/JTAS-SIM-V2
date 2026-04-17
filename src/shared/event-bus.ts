// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Event Bus
// Cross-cutting event system that all components emit to.
// Session recorder, doctrine engine, and snapshot all subscribe.
// Designed as foundation layer — built first, used by everything.
// ═══════════════════════════════════════════════════════════════

export type SimEventType =
  // Session lifecycle
  | 'session:started'
  | 'session:paused'
  | 'session:resumed'
  | 'session:ended'
  | 'session:aborted'

  // CAS step progression
  | 'step:changed'
  | 'step:completed'
  | 'step:skipped'

  // Communications
  | 'comms:jtac_transmitted'
  | 'comms:pilot_responded'
  | 'comms:fdo_responded'
  | 'comms:gfc_responded'
  | 'comms:system_message'

  // 9-Line
  | 'nineline:line_set'
  | 'nineline:complete'
  | 'nineline:readback'

  // Engagement
  | 'engagement:ip_inbound'
  | 'engagement:in_call'
  | 'engagement:cleared_hot'
  | 'engagement:continue_dry'
  | 'engagement:abort'
  | 'engagement:weapon_release'
  | 'engagement:weapon_impact'
  | 'engagement:bda_reported'

  // Doctrine
  | 'doctrine:violation'
  | 'doctrine:warning'
  | 'doctrine:info'

  // Entities
  | 'entity:aircraft_updated'
  | 'entity:friendly_updated'
  | 'entity:enemy_updated'
  | 'entity:firing_unit_updated'

  // Scoring
  | 'score:step_scored'
  | 'score:final_computed';

export interface SimEvent {
  type: SimEventType;
  timestamp: string;
  sessionId: string;
  data: Record<string, unknown>;
  source: string;              // Which component emitted this
}

type EventHandler = (event: SimEvent) => void;

class EventBus {
  private handlers: Map<SimEventType, Set<EventHandler>> = new Map();
  private globalHandlers: Set<EventHandler> = new Set();
  private eventLog: SimEvent[] = [];
  private recording: boolean = false;

  // ── Subscribe to specific event type ──
  on(type: SimEventType, handler: EventHandler): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    this.handlers.get(type)!.add(handler);

    // Return unsubscribe function
    return () => {
      this.handlers.get(type)?.delete(handler);
    };
  }

  // ── Subscribe to ALL events (for session recorder, logging) ──
  onAll(handler: EventHandler): () => void {
    this.globalHandlers.add(handler);
    return () => {
      this.globalHandlers.delete(handler);
    };
  }

  // ── Emit an event ──
  emit(event: SimEvent): void {
    // Record if recording
    if (this.recording) {
      this.eventLog.push(event);
    }

    // Notify specific handlers
    const handlers = this.handlers.get(event.type);
    if (handlers) {
      handlers.forEach(handler => {
        try {
          handler(event);
        } catch (err) {
          console.error(`Event handler error for ${event.type}:`, err);
        }
      });
    }

    // Notify global handlers
    this.globalHandlers.forEach(handler => {
      try {
        handler(event);
      } catch (err) {
        console.error(`Global event handler error:`, err);
      }
    });
  }

  // ── Convenience emitter ──
  emitSimple(
    type: SimEventType,
    sessionId: string,
    source: string,
    data: Record<string, unknown> = {}
  ): void {
    this.emit({
      type,
      timestamp: new Date().toISOString(),
      sessionId,
      source,
      data,
    });
  }

  // ── Recording controls (for session recorder) ──
  startRecording(): void {
    this.recording = true;
    this.eventLog = [];
  }

  stopRecording(): SimEvent[] {
    this.recording = false;
    return [...this.eventLog];
  }

  getEventLog(): SimEvent[] {
    return [...this.eventLog];
  }

  clearEventLog(): void {
    this.eventLog = [];
  }

  // ── Query recorded events ──
  getEventsByType(type: SimEventType): SimEvent[] {
    return this.eventLog.filter(e => e.type === type);
  }

  getEventsBySource(source: string): SimEvent[] {
    return this.eventLog.filter(e => e.source === source);
  }

  getEventsInRange(start: string, end: string): SimEvent[] {
    return this.eventLog.filter(e => e.timestamp >= start && e.timestamp <= end);
  }

  // ── Cleanup ──
  removeAllListeners(): void {
    this.handlers.clear();
    this.globalHandlers.clear();
  }
}

// Singleton instance — shared across the entire application
export const eventBus = new EventBus();
