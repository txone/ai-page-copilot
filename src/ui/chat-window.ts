import type { ThemeConfig } from '../types';
import { buildStyles } from './styles';

/**
 * Generates the full HTML for the popup chat window.
 */
export function buildChatWindowHTML(theme: Partial<ThemeConfig> = {}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AI Page Copilot</title>
  <style>${buildStyles(theme)}</style>
</head>
<body>
  <div id="copilot-root">
    <div class="copilot-header">
      <div>
        <h1>🤖 AI Page Copilot</h1>
        <span class="status" id="status-text">Connecting...</span>
      </div>
      <div>
        <span class="page-badge" id="page-count">0 pages</span>
      </div>
    </div>
    <div class="copilot-messages" id="messages"></div>
    <div class="copilot-input-area">
      <textarea id="input" rows="1" placeholder="Ask me anything about this page..." autocomplete="off"></textarea>
      <button id="send-btn">Send</button>
    </div>
  </div>
  <script>
    // This script is injected into the popup and communicates back to the
    // opener via postMessage. The actual AI / bus logic lives in the main
    // library; this is just the thin UI shell.

    const messagesEl = document.getElementById('messages');
    const inputEl = document.getElementById('input');
    const sendBtn = document.getElementById('send-btn');
    const statusText = document.getElementById('status-text');
    const pageCountEl = document.getElementById('page-count');

    // Auto-resize textarea
    inputEl.addEventListener('input', () => {
      inputEl.style.height = 'auto';
      inputEl.style.height = Math.min(inputEl.scrollHeight, 120) + 'px';
    });

    // Send on Enter (Shift+Enter for newline)
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendBtn.click();
      }
    });

    // Expose API for the main library to drive the UI
    window.__copilotUI = {
      addMessage(role, content) {
        const div = document.createElement('div');
        div.className = 'msg ' + role;
        div.textContent = content;
        messagesEl.appendChild(div);
        messagesEl.scrollTop = messagesEl.scrollHeight;
        return div;
      },
      updateMessage(el, content) {
        if (el) el.textContent = content;
        messagesEl.scrollTop = messagesEl.scrollHeight;
      },
      setStatus(text) {
        statusText.textContent = text;
      },
      setPageCount(n) {
        pageCountEl.textContent = n + ' page' + (n !== 1 ? 's' : '');
      },
      setLoading(loading) {
        sendBtn.disabled = loading;
        if (loading) {
          sendBtn.textContent = '...';
        } else {
          sendBtn.textContent = 'Send';
          inputEl.focus();
        }
      },
      onSend: null, // set by library
    };

    sendBtn.addEventListener('click', () => {
      const text = inputEl.value.trim();
      if (!text) return;
      inputEl.value = '';
      inputEl.style.height = 'auto';
      if (window.__copilotUI.onSend) {
        window.__copilotUI.onSend(text);
      }
    });

    // Notify opener that popup is ready
    if (window.opener) {
      window.opener.postMessage({ __aiCopilot: true, type: 'copilot:popup-ready' }, location.origin);
    }

    // Handle close
    window.addEventListener('beforeunload', () => {
      if (window.opener) {
        window.opener.postMessage({ __aiCopilot: true, type: 'copilot:popup-closing' }, location.origin);
      }
    });
  </script>
</body>
</html>`;
}
