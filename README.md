# ai-page-copilot

An AI-powered popup copilot that controls same-origin web pages via `postMessage`. Compatible with **Chrome Built-in AI** and custom LLM providers.

## Features

- 🪟 **Same-origin popup window** – independent chat UI that persists across page navigations
- 🤖 **AI conversation** with full page context awareness
- 🎯 **Page control protocol** – navigate, click, fill forms, extract content, scroll, and more
- 📡 **Multi-page control** via `postMessage` (prioritizes the most recently focused page)
- 🧩 **Chrome AI compatible** – works with `window.ai` Prompt API (Chrome 127+)
- 🔌 **Pluggable providers** – Chrome AI, OpenAI-compatible endpoints, or custom handlers
- 📋 **Built-in LLM prompts** – system prompts included for immediate AI use
- 🔒 **Security** – same-origin only, action whitelisting, before/after hooks
- ♻️ **Lifecycle management** – heartbeat, reconnection, clean teardown

## Installation

```bash
npm install ai-page-copilot
```

## Quick Start

### With Chrome Built-in AI

```js
import { AICopilot } from 'ai-page-copilot';

const copilot = AICopilot.create({
  provider: { type: 'chrome-ai' },
});

copilot.open(); // Opens the chat popup
```

### With OpenAI-compatible API

```js
import { AICopilot } from 'ai-page-copilot';

const copilot = AICopilot.create({
  provider: {
    type: 'custom',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    options: {
      apiKey: 'YOUR_API_KEY',
      model: 'gpt-4',
    },
  },
});

copilot.open();
```

### With Custom Handler

```js
import { AICopilot } from 'ai-page-copilot';

const copilot = AICopilot.create({
  provider: {
    type: 'external',
    handler: async (messages, signal) => {
      // Call your own AI service
      const res = await fetch('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ messages }),
        signal,
      });
      const data = await res.json();
      return data.reply;
    },
  },
});

copilot.open();
```

## Multi-Page Control

The copilot can control multiple same-origin pages. Each page that imports the client automatically registers with the popup via `postMessage`.

```js
// On additional pages, just create a PageController
import { PageController } from 'ai-page-copilot';

const controller = new PageController({
  pageId: 'settings-page',
});

// Connect to the copilot popup (via window.open reference or opener)
if (window.opener) {
  controller.connectPopup(window.opener);
}
```

The copilot **prioritizes the most recently focused page** when executing actions.

## AI Action Protocol

The AI outputs actions in fenced code blocks tagged `action`:

```
\`\`\`action
{ "type": "click", "params": { "selector": "#submit-btn" } }
\`\`\`
```

### Available Actions

| Action      | Description                          | Params                              |
|-------------|--------------------------------------|-------------------------------------|
| `navigate`  | Navigate to a URL (same-origin)      | `url: string`                       |
| `click`     | Click an element                     | `selector: string`                  |
| `fill`      | Fill an input/textarea               | `selector: string, value: string`   |
| `select`    | Select dropdown option               | `selector: string, value: string`   |
| `scroll`    | Scroll the page                      | `direction: "up"\|"down", amount: number` |
| `extract`   | Extract text from element            | `selector: string`                  |
| `evaluate`  | Run JavaScript on the page           | `code: string`                      |
| `highlight` | Highlight element with blue outline  | `selector: string`                  |
| `wait`      | Wait for a duration                  | `ms: number`                        |
| `back`      | Browser history back                 | —                                   |
| `forward`   | Browser history forward              | —                                   |
| `reload`    | Reload the page                      | —                                   |

## Configuration

```ts
interface AICopilotConfig {
  /** AI provider configuration */
  provider: AIProviderConfig;
  /** Popup window size (default: 420x620) */
  windowSize?: { width: number; height: number };
  /** Extra text appended to the system prompt */
  systemPromptExtra?: string;
  /** Max conversation history length (default: 50) */
  maxHistory?: number;
  /** Whitelist of allowed action types */
  allowedActions?: ActionType[];
  /** Allowed origins for postMessage (default: current origin) */
  allowedOrigins?: string[];
  /** UI theme overrides */
  theme?: Partial<ThemeConfig>;
  /** Hook: called before action execution, return false to block */
  onBeforeAction?: (action: PageAction) => boolean | Promise<boolean>;
  /** Hook: called after action execution */
  onAfterAction?: (action: PageAction, result: ActionResult) => void;
}
```

## Using the LLM Prompts Directly

The built-in system prompt is exported for use with your own AI integration:

```js
import { buildSystemPrompt, SYSTEM_PROMPT_CORE } from 'ai-page-copilot/prompts';

// Get the full system prompt
const prompt = buildSystemPrompt('Only click buttons, never fill forms.');

// Or use the raw core prompt
console.log(SYSTEM_PROMPT_CORE);
```

## Security

- **Same-origin only**: All postMessage communication is restricted to the same origin. Cross-origin navigation is blocked.
- **Action whitelisting**: Use `allowedActions` to restrict what the AI can do.
- **Before-action hooks**: Use `onBeforeAction` to inspect and block actions before execution.
- **Code execution limits**: The `evaluate` action is limited to 5000 characters.
- **No sensitive data leakage**: Page context only includes interactive element metadata, not full page content.

## Lifecycle

```js
const copilot = AICopilot.create({ ... });

copilot.on('open', () => console.log('Popup opened'));
copilot.on('close', () => console.log('Popup closed'));
copilot.on('statusChange', (status) => console.log('Status:', status));
copilot.on('pageConnected', (page) => console.log('Page connected:', page));
copilot.on('pageDisconnected', (id) => console.log('Page disconnected:', id));

// Check status
console.log(copilot.status); // 'idle' | 'open' | 'closed' | 'error'

// Programmatic chat
const reply = await copilot.sendMessage('Click the login button');

// Clean up
copilot.destroy();
```

## License

MIT
