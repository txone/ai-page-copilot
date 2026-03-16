import type { ActionType, PageAction } from '../types';

/**
 * Action schema definitions for the AI protocol.
 * The AI must output JSON action blocks in a fenced code block tagged `action`.
 */

export const ACTION_SCHEMAS: Record<ActionType, { description: string; params: Record<string, string> }> = {
  navigate: {
    description: 'Navigate the page to a URL (same-origin only).',
    params: { url: 'string – target URL (relative or absolute, same-origin)' },
  },
  click: {
    description: 'Click an element matching a CSS selector.',
    params: { selector: 'string – CSS selector of the element to click' },
  },
  fill: {
    description: 'Fill a text input or textarea with a value.',
    params: { selector: 'string – CSS selector', value: 'string – text to fill' },
  },
  select: {
    description: 'Select a value in a <select> dropdown.',
    params: { selector: 'string – CSS selector', value: 'string – option value to select' },
  },
  scroll: {
    description: 'Scroll the page up or down.',
    params: { direction: '"up" | "down"', amount: 'number – pixels (default 300)' },
  },
  extract: {
    description: 'Extract text content from an element.',
    params: { selector: 'string – CSS selector of the element' },
  },
  evaluate: {
    description: 'Execute a JavaScript snippet on the page and return the result.',
    params: { code: 'string – JS code (max 5000 chars, runs in page context)' },
  },
  highlight: {
    description: 'Highlight an element with a blue outline and scroll it into view.',
    params: { selector: 'string – CSS selector' },
  },
  wait: {
    description: 'Wait for a specified duration.',
    params: { ms: 'number – milliseconds to wait (max 10000)' },
  },
  back: {
    description: 'Go back in browser history.',
    params: {},
  },
  forward: {
    description: 'Go forward in browser history.',
    params: {},
  },
  reload: {
    description: 'Reload the current page.',
    params: {},
  },
};

/**
 * Generates a human-readable action reference for inclusion in
 * the system prompt so the LLM knows what it can do.
 */
export function buildActionReference(): string {
  const lines: string[] = ['Available actions (use JSON inside ```action fenced blocks):'];
  for (const [type, schema] of Object.entries(ACTION_SCHEMAS)) {
    const params = Object.entries(schema.params)
      .map(([k, v]) => `    ${k}: ${v}`)
      .join('\n');
    lines.push(`\n- **${type}**: ${schema.description}`);
    if (params) lines.push(`  params:\n${params}`);
  }
  return lines.join('\n');
}
