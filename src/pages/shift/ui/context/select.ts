import { ContextPanel, type ContextCommand, type ContextInput, type ContextRule } from './panel';
import { sessionContext } from './session';
import { ventilationContext } from './ventilation';
import { receivingContext } from './receiving';
import { movementContext } from './movement';
import { stealthContext } from './stealth';
import { itemsContext } from './items';

// The first matching rule owns the entire row, including intentionally empty states.
const rules: readonly ContextRule[] = [
  sessionContext, ventilationContext, receivingContext, movementContext, stealthContext, itemsContext,
];

function sameCommand(a: ContextCommand, b: ContextCommand) {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  return a.kind === b.kind && a.id === b.id;
}

export function selectContext(input: ContextInput, previous?: ContextPanel) {
  const panel = new ContextPanel();
  for (const rule of rules) if (rule(input, panel)) break;

  if (!previous || previous.buttons.length !== panel.buttons.length) return panel;
  const before = previous.description, after = panel.description;
  if (before?.name !== after?.name || before?.sub !== after?.sub ||
      before?.title !== after?.title || before?.detail !== after?.detail) return panel;
  for (let i = 0; i < panel.buttons.length; i++) {
    const a = panel.buttons[i], b = previous.buttons[i];
    if (a.label !== b.label || a.variant !== b.variant || !sameCommand(a.command, b.command)) return panel;
  }
  return previous;
}
