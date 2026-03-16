import type { CopilotStatus, LifecycleEvents } from '../types';

type EventKey = keyof LifecycleEvents;

/**
 * LifecycleManager – tracks popup status, emits events, handles heartbeat.
 */
export class LifecycleManager {
  private _status: CopilotStatus = 'idle';
  private listeners = new Map<EventKey, Set<(...args: unknown[]) => void>>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private popupRef: Window | null = null;

  get status(): CopilotStatus {
    return this._status;
  }

  /** Register popup window reference for heartbeat checks */
  trackPopup(popup: Window): void {
    this.popupRef = popup;
    this.setStatus('open');
    this.startHeartbeat();
  }

  /** Call when popup is intentionally closed */
  notifyClosed(): void {
    this.stopHeartbeat();
    this.popupRef = null;
    this.setStatus('closed');
    this.emit('close');
  }

  on<K extends EventKey>(event: K, fn: LifecycleEvents[K]): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as (...args: unknown[]) => void);
    return () => set!.delete(fn as (...args: unknown[]) => void);
  }

  private emit(event: EventKey, ...args: unknown[]): void {
    const set = this.listeners.get(event);
    if (set) {
      for (const fn of set) {
        try {
          fn(...args);
        } catch {
          // protect emitter
        }
      }
    }
  }

  private setStatus(status: CopilotStatus): void {
    if (status === this._status) return;
    this._status = status;
    this.emit('statusChange', status);
  }

  /** Poll whether the popup is still open */
  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.popupRef && this.popupRef.closed) {
        this.notifyClosed();
      }
    }, 1000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  destroy(): void {
    this.stopHeartbeat();
    this.listeners.clear();
    this.popupRef = null;
    this.setStatus('closed');
  }
}
