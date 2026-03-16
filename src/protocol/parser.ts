import type { PageAction, ActionType } from '../types';

/**
 * Parse the AI's text response and extract action blocks.
 *
 * Convention: the AI outputs actions inside fenced code blocks tagged `action`:
 *
 * ```action
 * { "type": "click", "params": { "selector": "#btn" } }
 * ```
 *
 * Multiple action blocks can appear in a single response (sequential execution).
 */
export function parseActions(text: string): PageAction[] {
  const actions: PageAction[] = [];
  // Match ```action ... ``` blocks
  const regex = /```action\s*\n([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const raw = match[1].trim();
    try {
      const parsed = JSON.parse(raw);
      // Support single action or array of actions
      const items: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (isValidAction(item)) {
          actions.push(item as PageAction);
        }
      }
    } catch {
      // Malformed JSON – skip
    }
  }
  return actions;
}

const VALID_TYPES = new Set<string>([
  'navigate', 'click', 'fill', 'select', 'scroll',
  'extract', 'evaluate', 'highlight', 'wait',
  'back', 'forward', 'reload',
]);

function isValidAction(obj: unknown): obj is PageAction {
  if (!obj || typeof obj !== 'object') return false;
  const a = obj as Record<string, unknown>;
  return typeof a.type === 'string' && VALID_TYPES.has(a.type) && (a.params === undefined || typeof a.params === 'object');
}

/** Filter actions against an allowlist */
export function filterActions(actions: PageAction[], allowed: ActionType[]): PageAction[] {
  if (!allowed.length) return actions; // empty = all allowed
  const set = new Set<string>(allowed);
  return actions.filter(a => set.has(a.type));
}
