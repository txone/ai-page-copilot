// ─── Main Entry ───────────────────────────────────────────────────────────────

export { AICopilot } from './core/window-manager';
export { PageController } from './core/page-controller';
export { MessageBus } from './core/message-bus';
export { LifecycleManager } from './core/lifecycle';
export { ActionExecutor } from './protocol/executor';
export { parseActions, filterActions } from './protocol/parser';
export { ACTION_SCHEMAS, buildActionReference } from './protocol/actions';
export { createProvider, ChromeAIProvider, CustomProvider, ExternalProvider } from './ai/provider';
export { buildSystemPrompt, buildContextMessage, buildActionResultMessage, SYSTEM_PROMPT_CORE } from './ai/prompts';

// Re-export all types
export type {
  AICopilotConfig,
  AIProviderConfig,
  ChromeAIOptions,
  CustomProviderOptions,
  ExternalAIHandler,
  ChatMessage,
  ActionType,
  PageAction,
  ActionResult,
  BusMessageType,
  BusMessage,
  PageInfo,
  CopilotStatus,
  LifecycleEvents,
  ThemeConfig,
} from './types';
