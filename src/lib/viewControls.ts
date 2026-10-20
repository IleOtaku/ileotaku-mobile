import type { DMMessage } from '@/shared/webTypes';
export type ViewChoice = DMMessage['viewSettings'];
export function newViewChoice(mode: NonNullable<ViewChoice>['mode'], amount?: number): NonNullable<ViewChoice> {
  if (mode === 'timed' && (!Number.isInteger(amount) || amount! < 1 || amount! > 43200)) throw Error('Choose a timer between one minute and 30 days.');
  if (mode === 'multi_view' && (!Number.isInteger(amount) || amount! < 1 || amount! > 10)) throw Error('Choose between one and ten total views.');
  return { mode, viewCount: 0, ...(mode === 'timed' ? { deleteAfterMinutes: amount } : mode === 'multi_view' ? { maxViews: amount } : {}) };
}
export function viewChoiceLabel(value: ViewChoice) {
  if (!value) return 'Standard';
  if (value.mode === 'view_once') return 'View once';
  if (value.mode === 'multi_view') return `${value.maxViews} views total`;
  if (value.mode === 'daily') return 'Once a day · UTC';
  return `${value.deleteAfterMinutes} min after first open`;
}
