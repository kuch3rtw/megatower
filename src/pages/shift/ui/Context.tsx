import { ShiftIcon } from '../../../entities/shift';
import { createSnapshot } from '../../../shared/lib/snapshot';
import { Button } from '../../../shared/ui/Button';
import type { ContextPanel, ContextCommand } from './context/panel';

type ContextState = {
  panel: ContextPanel;
  urgent: boolean;
  dispatch(command: ContextCommand): void;
};

export const contextView = createSnapshot<ContextState | { panel?: undefined }>({});

export function Context() {
  const state = contextView.useSnapshot();
  if (!state.panel) return <div id="context" className="row" />;
  const { description, buttons } = state.panel;
  return (
    <div id="context" className={state.urgent ? 'row urgent' : 'row'}>
      {description && (
        <div key={description.name + '\n' + description.sub}>
          <b className={description.title}>{description.name}</b>
          <p className={description.detail}>{description.sub}</p>
        </div>
      )}
      {buttons.map(({ label, command, variant }) => (
        <Button key={label} variant={variant} onClick={() => state.dispatch(command)}
          aria-label={variant === 'cancel' ? 'Отмена' : undefined}>
          {variant === 'cancel' ? <ShiftIcon name="close" /> : label}
        </Button>
      ))}
    </div>
  );
}
