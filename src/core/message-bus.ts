import type { BusMessage, BusMessageType } from '../types';

let _counter = 0;
function uid(): string {
  return `${Date.now().toString(36)}-${(++_counter).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

type MessageHandler<T = unknown> = (msg: BusMessage<T>, source: MessageEventSource | null) => void;

/**
 * MessageBus – thin same-origin postMessage abstraction.
 *
 * All messages carry a `__aiCopilot` brand so we never collide with other
 * libraries that also use postMessage.
 */
export class MessageBus {
  private handlers = new Map<BusMessageType, Set<MessageHandler>>();
  private pendingReplies = new Map<string, { resolve: (v: unknown) => void; timer: ReturnType<typeof setTimeout> }>();
  private listenTarget: Window;
  private pageId: string;
  private allowedOrigins: Set<string>;
  private _onMessage: ((e: MessageEvent) => void) | null = null;

  constructor(opts: { pageId: string; listenTarget?: Window; allowedOrigins?: string[] }) {
    this.pageId = opts.pageId;
    this.listenTarget = opts.listenTarget ?? window;
    this.allowedOrigins = new Set(opts.allowedOrigins ?? [location.origin]);
    this.startListening();
  }

  // ── Send ──────────────────────────────────────────────────────────────────

  /** Fire-and-forget send to a specific window */
  send<T>(target: Window, type: BusMessageType, payload: T): string {
    const id = uid();
    const msg: BusMessage<T> = {
      __aiCopilot: true,
      id,
      type,
      sourcePageId: this.pageId,
      payload,
      timestamp: Date.now(),
    };
    target.postMessage(msg, this.allowedOrigins.values().next().value as string);
    return id;
  }

  /** Send and wait for a reply bearing the same message id */
  sendAndWait<T, R = unknown>(target: Window, type: BusMessageType, payload: T, timeoutMs = 5000): Promise<R> {
    const id = this.send(target, type, payload);
    return new Promise<R>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingReplies.delete(id);
        reject(new Error(`MessageBus: reply timeout for ${type} (${id})`));
      }, timeoutMs);
      this.pendingReplies.set(id, { resolve: resolve as (v: unknown) => void, timer });
    });
  }

  /** Reply to a specific message id */
  reply<T>(target: Window, originalMsgId: string, type: BusMessageType, payload: T): void {
    const msg: BusMessage<T> = {
      __aiCopilot: true,
      id: originalMsgId,
      type,
      sourcePageId: this.pageId,
      payload,
      timestamp: Date.now(),
    };
    target.postMessage(msg, this.allowedOrigins.values().next().value as string);
  }

  // ── Listen ────────────────────────────────────────────────────────────────

  on<T = unknown>(type: BusMessageType, handler: MessageHandler<T>): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(handler as MessageHandler);
    return () => set!.delete(handler as MessageHandler);
  }

  private startListening(): void {
    this._onMessage = (e: MessageEvent) => {
      if (!this.allowedOrigins.has(e.origin)) return;
      const data = e.data as BusMessage | undefined;
      if (!data || data.__aiCopilot !== true) return;

      // Check pending reply first
      const pending = this.pendingReplies.get(data.id);
      if (pending) {
        clearTimeout(pending.timer);
        this.pendingReplies.delete(data.id);
        pending.resolve(data.payload);
        return;
      }

      // Dispatch to handlers
      const set = this.handlers.get(data.type);
      if (set) {
        for (const h of set) {
          try {
            h(data, e.source);
          } catch {
            // handler error – swallow to protect bus
          }
        }
      }
    };
    this.listenTarget.addEventListener('message', this._onMessage);
  }

  /** Broadcast to all same-origin iframes + opener (useful from popup) */
  broadcast(type: BusMessageType, payload: unknown, targets: Window[]): void {
    for (const w of targets) {
      try {
        this.send(w, type, payload);
      } catch {
        // target may be closed
      }
    }
  }

  destroy(): void {
    if (this._onMessage) {
      this.listenTarget.removeEventListener('message', this._onMessage);
      this._onMessage = null;
    }
    for (const { timer } of this.pendingReplies.values()) clearTimeout(timer);
    this.pendingReplies.clear();
    this.handlers.clear();
  }
}
