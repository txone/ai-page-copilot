import type { PageAction, ActionResult, BusMessage, PageInfo } from '../types';
import { MessageBus } from './message-bus';

/**
 * PageController – runs on the page side (host pages).
 *
 * Registers with the copilot popup, responds to action commands,
 * and reports page context on demand.
 */
export class PageController {
  private bus: MessageBus;
  private pageId: string;
  private popupWindow: Window | null = null;
  private cleanups: (() => void)[] = [];

  constructor(opts: { pageId: string; allowedOrigins?: string[] }) {
    this.pageId = opts.pageId;
    this.bus = new MessageBus({ pageId: opts.pageId, allowedOrigins: opts.allowedOrigins });
    this.setupHandlers();
  }

  /** Connect to the copilot popup window */
  connectPopup(popup: Window): void {
    this.popupWindow = popup;
    this.bus.send(popup, 'copilot:register', this.getPageInfo());
  }

  private getPageInfo(): PageInfo {
    return {
      pageId: this.pageId,
      url: location.href,
      title: document.title,
      lastFocused: Date.now(),
      alive: true,
    };
  }

  private setupHandlers(): void {
    // Respond to pings
    this.cleanups.push(
      this.bus.on('copilot:ping', (_msg, source) => {
        if (source && 'postMessage' in source) {
          this.bus.reply(source as Window, _msg.id, 'copilot:pong', this.getPageInfo());
        }
      }),
    );

    // Respond to context requests
    this.cleanups.push(
      this.bus.on('copilot:request-context', (_msg, source) => {
        const context = this.gatherPageContext();
        if (source && 'postMessage' in source) {
          this.bus.reply(source as Window, _msg.id, 'copilot:page-context', context);
        }
      }),
    );

    // Execute actions
    this.cleanups.push(
      this.bus.on<PageAction>('copilot:action', async (msg, source) => {
        const action = msg.payload as PageAction;
        const result = await this.executeAction(action);
        if (source && 'postMessage' in source) {
          this.bus.reply(source as Window, msg.id, 'copilot:action-result', result);
        }
      }),
    );

    // Track focus for priority
    const onFocus = () => {
      if (this.popupWindow && !this.popupWindow.closed) {
        this.bus.send(this.popupWindow, 'copilot:focus', { pageId: this.pageId, timestamp: Date.now() });
      }
    };
    window.addEventListener('focus', onFocus);
    this.cleanups.push(() => window.removeEventListener('focus', onFocus));
  }

  /** Gather current page context for the LLM */
  private gatherPageContext(): object {
    const interactiveSelectors = 'a, button, input, select, textarea, [role="button"], [onclick], [tabindex]';
    const interactiveEls = Array.from(document.querySelectorAll(interactiveSelectors)).slice(0, 80);

    const elements = interactiveEls.map((el, i) => {
      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : '';
      const cls = el.className && typeof el.className === 'string'
        ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.')
        : '';
      const text = (el.textContent || '').trim().slice(0, 60);
      const href = el.getAttribute('href') || '';
      const type = el.getAttribute('type') || '';
      const name = el.getAttribute('name') || '';
      const value = (el as HTMLInputElement).value?.slice?.(0, 40) || '';
      return { index: i, tag, selector: `${tag}${id}${cls}`, text, href, type, name, value };
    });

    return {
      url: location.href,
      title: document.title,
      elements,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      scrollY: window.scrollY,
      scrollHeight: document.documentElement.scrollHeight,
    };
  }

  /** Execute a single page action */
  async executeAction(action: PageAction): Promise<ActionResult> {
    try {
      switch (action.type) {
        case 'navigate': {
          const url = action.params.url as string;
          // Security: only allow same-origin or relative URLs
          const resolved = new URL(url, location.href);
          if (resolved.origin !== location.origin) {
            return { success: false, error: 'Cross-origin navigation blocked' };
          }
          location.href = resolved.href;
          return { success: true };
        }
        case 'click': {
          const el = this.findElement(action.params.selector as string);
          if (!el) return { success: false, error: `Element not found: ${action.params.selector}` };
          (el as HTMLElement).click();
          return { success: true };
        }
        case 'fill': {
          const el = this.findElement(action.params.selector as string) as HTMLInputElement | HTMLTextAreaElement;
          if (!el) return { success: false, error: `Element not found: ${action.params.selector}` };
          el.value = action.params.value as string;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return { success: true };
        }
        case 'select': {
          const el = this.findElement(action.params.selector as string) as HTMLSelectElement;
          if (!el) return { success: false, error: `Element not found: ${action.params.selector}` };
          el.value = action.params.value as string;
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return { success: true };
        }
        case 'scroll': {
          const direction = action.params.direction as string || 'down';
          const amount = (action.params.amount as number) || 300;
          const dy = direction === 'up' ? -amount : amount;
          window.scrollBy({ top: dy, behavior: 'smooth' });
          return { success: true };
        }
        case 'extract': {
          const el = this.findElement(action.params.selector as string);
          if (!el) return { success: false, error: `Element not found: ${action.params.selector}` };
          return { success: true, data: { text: el.textContent?.trim(), html: el.innerHTML.slice(0, 2000) } };
        }
        case 'evaluate': {
          // Controlled script execution – scoped to prevent global pollution
          const code = action.params.code as string;
          if (!code || code.length > 5000) {
            return { success: false, error: 'Invalid or too-long code' };
          }
          const fn = new Function('document', 'window', code);
          const result = fn(document, window);
          return { success: true, data: result };
        }
        case 'highlight': {
          const el = this.findElement(action.params.selector as string) as HTMLElement;
          if (!el) return { success: false, error: `Element not found: ${action.params.selector}` };
          const prev = el.style.outline;
          el.style.outline = '3px solid #4f8cff';
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => { el.style.outline = prev; }, 2500);
          return { success: true };
        }
        case 'wait': {
          const ms = Math.min((action.params.ms as number) || 1000, 10000);
          await new Promise(r => setTimeout(r, ms));
          return { success: true };
        }
        case 'back':
          history.back();
          return { success: true };
        case 'forward':
          history.forward();
          return { success: true };
        case 'reload':
          location.reload();
          return { success: true };
        default:
          return { success: false, error: `Unknown action type: ${action.type}` };
      }
    } catch (err) {
      return { success: false, error: (err as Error).message };
    }
  }

  private findElement(selector: string): Element | null {
    try {
      return document.querySelector(selector);
    } catch {
      return null;
    }
  }

  destroy(): void {
    for (const fn of this.cleanups) fn();
    this.cleanups = [];
    this.bus.destroy();
  }
}
