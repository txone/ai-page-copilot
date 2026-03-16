import type { PageAction, ActionResult, PageInfo } from '../types';
import { MessageBus } from '../core/message-bus';

/**
 * ActionExecutor – runs inside the copilot popup to dispatch actions
 * to the appropriate page via postMessage.
 */
export class ActionExecutor {
  private bus: MessageBus;
  private pages: Map<string, { window: Window; info: PageInfo }>;

  constructor(bus: MessageBus, pages: Map<string, { window: Window; info: PageInfo }>) {
    this.bus = bus;
    this.pages = pages;
  }

  /** Execute a series of actions sequentially, targeting the active page by default */
  async executeAll(actions: PageAction[], activePageId?: string): Promise<ActionResult[]> {
    const results: ActionResult[] = [];
    for (const action of actions) {
      const targetId = action.targetPageId || activePageId;
      const result = await this.execute(action, targetId);
      results.push(result);
      // If an action fails, stop the sequence
      if (!result.success) break;
    }
    return results;
  }

  async execute(action: PageAction, targetPageId?: string): Promise<ActionResult> {
    const target = this.resolveTarget(targetPageId);
    if (!target) {
      return { success: false, error: 'No target page available. Make sure at least one page is connected.' };
    }
    try {
      const result = await this.bus.sendAndWait<PageAction, ActionResult>(
        target.window,
        'copilot:action',
        action,
        15000,
      );
      return result;
    } catch (err) {
      return { success: false, error: (err as Error).message };
    }
  }

  /** Request page context from target page */
  async requestContext(targetPageId?: string): Promise<object | null> {
    const target = this.resolveTarget(targetPageId);
    if (!target) return null;
    try {
      return await this.bus.sendAndWait<null, object>(target.window, 'copilot:request-context', null, 5000);
    } catch {
      return null;
    }
  }

  private resolveTarget(pageId?: string): { window: Window; info: PageInfo } | undefined {
    if (pageId) return this.pages.get(pageId);
    // Find the most recently focused page
    let best: { window: Window; info: PageInfo } | undefined;
    for (const entry of this.pages.values()) {
      if (!best || entry.info.lastFocused > best.info.lastFocused) {
        best = entry;
      }
    }
    return best;
  }
}
