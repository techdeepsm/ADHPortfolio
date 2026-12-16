// Fixed colors per system (categorical slots 1-3, validated set). Color follows the system, never its rank.
export const SYSTEM_COLOR = {
  aztec: 'var(--series-1)',
  neuralith: 'var(--series-2)',
  other: 'var(--series-3)',
};
export const TOTAL_COLOR = 'var(--text-primary)';
export function systemColor(id) { return SYSTEM_COLOR[id] || 'var(--text-secondary)'; }
