import type { ThemeConfig } from '../types';

const DEFAULT_THEME: ThemeConfig = {
  primaryColor: '#4f8cff',
  bgColor: '#1e1e2e',
  textColor: '#cdd6f4',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  borderRadius: '12px',
};

export function buildStyles(theme: Partial<ThemeConfig> = {}): string {
  const t = { ...DEFAULT_THEME, ...theme };
  return `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body {
      width: 100%; height: 100%;
      background: ${t.bgColor};
      color: ${t.textColor};
      font-family: ${t.fontFamily};
      font-size: 14px;
      overflow: hidden;
    }
    #copilot-root {
      display: flex; flex-direction: column;
      height: 100vh; width: 100vw;
    }
    /* Header */
    .copilot-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 10px 16px;
      background: rgba(255,255,255,0.05);
      border-bottom: 1px solid rgba(255,255,255,0.08);
      flex-shrink: 0;
      -webkit-app-region: drag;
    }
    .copilot-header h1 {
      font-size: 15px; font-weight: 600; letter-spacing: 0.5px;
    }
    .copilot-header .status {
      font-size: 11px; opacity: 0.6;
    }
    /* Messages */
    .copilot-messages {
      flex: 1; overflow-y: auto; padding: 12px 16px;
      display: flex; flex-direction: column; gap: 10px;
    }
    .copilot-messages::-webkit-scrollbar { width: 6px; }
    .copilot-messages::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 3px; }
    .msg {
      max-width: 85%; padding: 10px 14px;
      border-radius: ${t.borderRadius};
      line-height: 1.5; white-space: pre-wrap; word-break: break-word;
      font-size: 13.5px;
    }
    .msg.user {
      align-self: flex-end;
      background: ${t.primaryColor};
      color: #fff;
    }
    .msg.assistant {
      align-self: flex-start;
      background: rgba(255,255,255,0.07);
    }
    .msg.system {
      align-self: center;
      font-size: 12px; opacity: 0.5;
      background: transparent;
    }
    .msg code {
      background: rgba(0,0,0,0.3);
      padding: 1px 4px; border-radius: 4px;
      font-size: 12.5px;
    }
    .msg pre {
      background: rgba(0,0,0,0.3);
      padding: 8px; border-radius: 8px;
      overflow-x: auto; margin: 6px 0;
      font-size: 12px;
    }
    /* Input area */
    .copilot-input-area {
      display: flex; align-items: flex-end; gap: 8px;
      padding: 10px 16px 14px;
      background: rgba(255,255,255,0.03);
      border-top: 1px solid rgba(255,255,255,0.08);
      flex-shrink: 0;
    }
    .copilot-input-area textarea {
      flex: 1; resize: none;
      background: rgba(255,255,255,0.07);
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 10px;
      padding: 10px 14px;
      color: ${t.textColor};
      font-family: ${t.fontFamily};
      font-size: 13.5px;
      outline: none;
      min-height: 42px; max-height: 120px;
      transition: border-color 0.15s;
    }
    .copilot-input-area textarea:focus {
      border-color: ${t.primaryColor};
    }
    .copilot-input-area button {
      background: ${t.primaryColor};
      color: #fff;
      border: none; border-radius: 10px;
      padding: 10px 18px;
      font-size: 13.5px; font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
      transition: opacity 0.15s;
    }
    .copilot-input-area button:hover { opacity: 0.85; }
    .copilot-input-area button:disabled { opacity: 0.4; cursor: not-allowed; }
    /* Page list badge */
    .page-badge {
      display: inline-block;
      padding: 2px 8px;
      background: rgba(79,140,255,0.15);
      color: ${t.primaryColor};
      border-radius: 6px;
      font-size: 11px;
      margin-left: 8px;
    }
    /* Loading dots */
    .loading-dots::after {
      content: '';
      animation: dots 1.4s steps(4, end) infinite;
    }
    @keyframes dots {
      0% { content: ''; }
      25% { content: '.'; }
      50% { content: '..'; }
      75% { content: '...'; }
    }
  `;
}
