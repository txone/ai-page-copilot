// ─── AI Provider ──────────────────────────────────────────────────────────────

/** Configuration for initializing AI Page Copilot */
export interface AICopilotConfig {
  /** AI provider: built-in Chrome AI, custom fetch-based, or user-supplied */
  provider: AIProviderConfig;
  /** Popup window dimensions */
  windowSize?: { width: number; height: number };
  /** Additional system prompt appended to the built-in one */
  systemPromptExtra?: string;
  /** Max conversation history length kept in memory */
  maxHistory?: number;
  /** Allowed action types the AI can execute (whitelist). If empty, all allowed. */
  allowedActions?: ActionType[];
  /** Origin whitelist for postMessage targets. Defaults to current origin. */
  allowedOrigins?: string[];
  /** Custom UI theme overrides */
  theme?: Partial<ThemeConfig>;
  /** Called before an action is executed. Return false to block it. */
  onBeforeAction?: (action: PageAction) => boolean | Promise<boolean>;
  /** Called after an action is executed */
  onAfterAction?: (action: PageAction, result: ActionResult) => void;
}

export interface ThemeConfig {
  primaryColor: string;
  bgColor: string;
  textColor: string;
  fontFamily: string;
  borderRadius: string;
}

export type AIProviderConfig =
  | { type: 'chrome-ai'; options?: ChromeAIOptions }
  | { type: 'custom'; endpoint: string; options?: CustomProviderOptions }
  | { type: 'external'; handler: ExternalAIHandler };

export interface ChromeAIOptions {
  temperature?: number;
  topK?: number;
}

export interface CustomProviderOptions {
  model?: string;
  apiKey?: string;
  headers?: Record<string, string>;
  temperature?: number;
  maxTokens?: number;
  /** Transform the request body before sending */
  transformRequest?: (messages: ChatMessage[]) => unknown;
  /** Transform the response to extract assistant text */
  transformResponse?: (data: unknown) => string;
}

export type ExternalAIHandler = (
  messages: ChatMessage[],
  signal?: AbortSignal,
) => Promise<string> | AsyncIterable<string>;

// ─── Chat ─────────────────────────────────────────────────────────────────────

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// ─── Actions / Protocol ───────────────────────────────────────────────────────

export type ActionType =
  | 'navigate'
  | 'click'
  | 'fill'
  | 'select'
  | 'scroll'
  | 'extract'
  | 'evaluate'
  | 'highlight'
  | 'wait'
  | 'back'
  | 'forward'
  | 'reload';

export interface PageAction {
  type: ActionType;
  params: Record<string, unknown>;
  /** Which page to target – defaults to the active (most recent focused) page */
  targetPageId?: string;
}

export interface ActionResult {
  success: boolean;
  data?: unknown;
  error?: string;
}

// ─── postMessage Protocol ─────────────────────────────────────────────────────

export type BusMessageType =
  | 'copilot:register'
  | 'copilot:action'
  | 'copilot:action-result'
  | 'copilot:ping'
  | 'copilot:pong'
  | 'copilot:page-context'
  | 'copilot:request-context'
  | 'copilot:focus';

export interface BusMessage<T = unknown> {
  __aiCopilot: true;
  id: string;
  type: BusMessageType;
  sourcePageId: string;
  payload: T;
  timestamp: number;
}

export interface PageInfo {
  pageId: string;
  url: string;
  title: string;
  lastFocused: number;
  /** Whether the client script is still alive */
  alive: boolean;
}

// ─── Lifecycle ────────────────────────────────────────────────────────────────

export type CopilotStatus = 'idle' | 'open' | 'closed' | 'error';

export interface LifecycleEvents {
  open: () => void;
  close: () => void;
  error: (err: Error) => void;
  statusChange: (status: CopilotStatus) => void;
  pageConnected: (page: PageInfo) => void;
  pageDisconnected: (pageId: string) => void;
}
