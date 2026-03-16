import type {
  AICopilotConfig,
  ChatMessage,
  PageAction,
  ActionResult,
  PageInfo,
  CopilotStatus,
  LifecycleEvents,
} from '../types';
import { MessageBus } from './message-bus';
import { LifecycleManager } from './lifecycle';
import { PageController } from './page-controller';
import { ActionExecutor } from '../protocol/executor';
import { parseActions, filterActions } from '../protocol/parser';
import { createProvider, type AIProvider } from '../ai/provider';
import { buildSystemPrompt, buildContextMessage, buildActionResultMessage } from '../ai/prompts';
import { buildChatWindowHTML } from '../ui/chat-window';

let _pageIdCounter = 0;

/**
 * AICopilot – main entry point.
 *
 * Call `AICopilot.create(config)` from any page to start the copilot system.
 * It registers the current page, opens the popup, and wires up AI + actions.
 */
export class AICopilot {
  private config: AICopilotConfig;
  private provider: AIProvider;
  private bus: MessageBus;
  private lifecycle: LifecycleManager;
  private pageController: PageController;
  private executor!: ActionExecutor;
  private pages = new Map<string, { window: Window; info: PageInfo }>();
  private history: ChatMessage[] = [];
  private maxHistory: number;
  private popupWindow: Window | null = null;
  private pageId: string;
  private systemPrompt: string;
  private abortController: AbortController | null = null;
  private cleanups: (() => void)[] = [];

  private constructor(config: AICopilotConfig) {
    this.config = config;
    this.maxHistory = config.maxHistory ?? 50;
    this.pageId = `page-${++_pageIdCounter}-${Date.now().toString(36)}`;

    // Build system prompt
    this.systemPrompt = buildSystemPrompt(config.systemPromptExtra);

    // Create AI provider
    this.provider = createProvider(config.provider);

    // Create bus on this page
    this.bus = new MessageBus({
      pageId: this.pageId,
      allowedOrigins: config.allowedOrigins,
    });

    // Lifecycle
    this.lifecycle = new LifecycleManager();

    // Page controller for this page
    this.pageController = new PageController({
      pageId: this.pageId,
      allowedOrigins: config.allowedOrigins,
    });

    // Register self
    this.pages.set(this.pageId, {
      window: window,
      info: {
        pageId: this.pageId,
        url: location.href,
        title: document.title,
        lastFocused: Date.now(),
        alive: true,
      },
    });

    this.executor = new ActionExecutor(this.bus, this.pages);
    this.setupBusHandlers();
  }

  // ── Static Factory ──────────────────────────────────────────────────────

  static create(config: AICopilotConfig): AICopilot {
    return new AICopilot(config);
  }

  // ── Public API ──────────────────────────────────────────────────────────

  /** Open the copilot popup window */
  open(): void {
    if (this.popupWindow && !this.popupWindow.closed) {
      this.popupWindow.focus();
      return;
    }

    const { width = 420, height = 620 } = this.config.windowSize ?? {};
    const left = window.screenX + window.outerWidth - width - 30;
    const top = window.screenY + 60;
    const features = `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=no,status=no,menubar=no,toolbar=no`;

    // Create a blank same-origin popup and write the chat UI into it
    const popup = window.open('about:blank', 'ai-copilot-popup', features);
    if (!popup) {
      console.error('[AI Copilot] Popup blocked. Please allow popups for this site.');
      return;
    }
    this.popupWindow = popup;

    // Write the full chat HTML
    popup.document.open();
    popup.document.write(buildChatWindowHTML(this.config.theme));
    popup.document.close();

    // Wait for the popup DOM to be ready
    const initInterval = setInterval(() => {
      if (popup.document.readyState === 'complete' && (popup as any).__copilotUI) {
        clearInterval(initInterval);
        this.onPopupReady(popup);
      }
    }, 50);

    // Timeout safety
    setTimeout(() => clearInterval(initInterval), 5000);

    this.lifecycle.trackPopup(popup);
    this.lifecycle.on('close', () => this.onPopupClosed());
  }

  /** Close the copilot popup */
  close(): void {
    if (this.popupWindow && !this.popupWindow.closed) {
      this.popupWindow.close();
    }
    this.lifecycle.notifyClosed();
  }

  /** Get current status */
  get status(): CopilotStatus {
    return this.lifecycle.status;
  }

  /** Subscribe to lifecycle events */
  on<K extends keyof LifecycleEvents>(event: K, fn: LifecycleEvents[K]): () => void {
    return this.lifecycle.on(event, fn);
  }

  /** Programmatically send a message to the AI */
  async sendMessage(text: string): Promise<string> {
    return this.processUserMessage(text);
  }

  /** Get connected pages */
  getPages(): PageInfo[] {
    return Array.from(this.pages.values()).map(p => p.info);
  }

  /** Destroy the copilot instance and clean up all resources */
  destroy(): void {
    this.close();
    this.abortController?.abort();
    for (const fn of this.cleanups) fn();
    this.cleanups = [];
    this.bus.destroy();
    this.lifecycle.destroy();
    this.pageController.destroy();
    this.provider.destroy();
    this.pages.clear();
    this.history = [];
  }

  // ── Internal ────────────────────────────────────────────────────────────

  private setupBusHandlers(): void {
    // Handle page registrations (from other tabs that embed the client)
    this.cleanups.push(
      this.bus.on<PageInfo>('copilot:register', (msg, source) => {
        const info = msg.payload as PageInfo;
        if (source && 'postMessage' in source) {
          this.pages.set(info.pageId, { window: source as Window, info });
          this.updatePageCount();
        }
      }),
    );

    // Handle focus events to update priorities
    this.cleanups.push(
      this.bus.on('copilot:focus', (msg) => {
        const payload = msg.payload as { pageId: string; timestamp: number };
        const entry = this.pages.get(payload.pageId);
        if (entry) {
          entry.info.lastFocused = payload.timestamp;
        }
      }),
    );

    // Handle pong (page alive check response)
    this.cleanups.push(
      this.bus.on<PageInfo>('copilot:pong', (msg) => {
        const info = msg.payload as PageInfo;
        const entry = this.pages.get(info.pageId);
        if (entry) {
          entry.info = { ...info, alive: true };
        }
      }),
    );

    // Listen for popup ready/closing signals
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      const data = e.data;
      if (!data || data.__aiCopilot !== true) return;
      if (data.type === 'copilot:popup-closing') {
        this.lifecycle.notifyClosed();
      }
    };
    window.addEventListener('message', onMessage);
    this.cleanups.push(() => window.removeEventListener('message', onMessage));
  }

  private onPopupReady(popup: Window): void {
    const ui = (popup as any).__copilotUI;
    if (!ui) return;

    ui.setStatus('Connected');
    this.updatePageCount();

    // Wire up send handler
    ui.onSend = (text: string) => {
      ui.addMessage('user', text);
      ui.setLoading(true);
      this.processUserMessage(text).then((reply) => {
        // The assistant message is already added inside processUserMessage
        ui.setLoading(false);
      }).catch((err) => {
        ui.addMessage('system', `Error: ${err.message}`);
        ui.setLoading(false);
      });
    };

    // Welcome message
    ui.addMessage('assistant', 'Hello! I\'m your AI Page Copilot. I can help you navigate, interact with, and understand this page.\n\nTry asking me to click a button, fill a form, or tell you what\'s on the page.');
  }

  private onPopupClosed(): void {
    this.abortController?.abort();
    this.popupWindow = null;
  }

  private async processUserMessage(text: string): Promise<string> {
    // Abort any in-flight request
    this.abortController?.abort();
    this.abortController = new AbortController();

    // Gather page context from the active page
    const context = await this.executor.requestContext();

    // Build messages
    const messages: ChatMessage[] = [
      { role: 'system', content: this.systemPrompt },
    ];

    // Add history
    for (const msg of this.history.slice(-(this.maxHistory * 2))) {
      messages.push(msg);
    }

    // Add context if available
    if (context) {
      messages.push({ role: 'user', content: buildContextMessage(context) });
    }

    // Add user message
    messages.push({ role: 'user', content: text });

    // Call AI
    const reply = await this.provider.chat(messages, this.abortController.signal);

    // Store in history
    this.history.push({ role: 'user', content: text });
    this.history.push({ role: 'assistant', content: reply });

    // Trim history
    while (this.history.length > this.maxHistory * 2) {
      this.history.shift();
    }

    // Show reply in popup
    const ui = this.popupWindow && !(this.popupWindow as Window).closed
      ? (this.popupWindow as any).__copilotUI
      : null;

    if (ui) {
      ui.addMessage('assistant', reply);
    }

    // Parse and execute actions
    let actions = parseActions(reply);
    if (actions.length > 0) {
      // Filter if whitelist is set
      if (this.config.allowedActions?.length) {
        actions = filterActions(actions, this.config.allowedActions);
      }

      // Before-action hook
      if (this.config.onBeforeAction) {
        const filtered: PageAction[] = [];
        for (const action of actions) {
          const allowed = await this.config.onBeforeAction(action);
          if (allowed) filtered.push(action);
        }
        actions = filtered;
      }

      if (actions.length > 0) {
        if (ui) ui.addMessage('system', `Executing ${actions.length} action(s)...`);

        const results = await this.executor.executeAll(actions);

        // After-action hook
        if (this.config.onAfterAction) {
          for (let i = 0; i < actions.length && i < results.length; i++) {
            this.config.onAfterAction(actions[i], results[i]);
          }
        }

        // Feed results back to history for next turn
        const resultMsg = buildActionResultMessage(
          results.map((r, i) => ({ type: actions[i].type, ...r })),
        );
        this.history.push({ role: 'user', content: resultMsg });

        if (ui) {
          ui.addMessage('system', resultMsg);
        }
      }
    }

    return reply;
  }

  private updatePageCount(): void {
    const ui = this.popupWindow && !this.popupWindow.closed
      ? (this.popupWindow as any).__copilotUI
      : null;
    if (ui) {
      ui.setPageCount(this.pages.size);
    }
  }
}
