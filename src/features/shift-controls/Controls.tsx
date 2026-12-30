import { controls, gear, seconds, ShiftIcon, type Game } from '../../entities/shift';
import { Button } from '../../shared/ui/Button';
import { createSnapshot } from '../../shared/lib/snapshot';

export type Aim = '' | 'magnet' | 'blink';
export type Command = 'quiet' | typeof controls[number] | 'exit' | 'wires' | 'duct';

export function controlState(g: Game, aim: Aim, paused: boolean) {
  const available = (g.zone.warehouse || g.zone.receiving) && !g.lift.ascending && !g.lift.departing;
  const cooldown = (id: 'magnet' | 'blink') => Math.max(0, Math.ceil(seconds(g.equipment.ready[id] - g.time)));
  return {
    relay: g.ventilation.inside, aim, quiet: g.player.quiet, canToggleQuiet: g.canToggleQuiet,
    optic: g.equipment.optic, available, canAim: available && !paused && !g.player.hidden,
    magnet: cooldown('magnet'), blink: cooldown('blink'),
    loadout: g.loadout,
  };
}

type Panel = ReturnType<typeof controlState> & { dispatch: (id: Command) => void };
export const panel = createSnapshot<Panel | { dispatch?: undefined }>({});

export function Controls() {
  const state = panel.useSnapshot();
  if (!state.dispatch) return null;
  const { dispatch } = state;
  if (state.relay) return (
    <div className="slots" id="duct-controls">
      {([['exit', 'К складу'], ['wires', 'К кабелю'], ['duct', 'К приёмке']] as const).map(([id, label]) =>
        <Button key={id} data-target={id} onClick={() => dispatch(id)}>{label}</Button>)}
    </div>
  );
  return (
    <div className="slots" id="controls">
      <QuietButton quiet={state.quiet} disabled={!state.canToggleQuiet} onClick={() => dispatch('quiet')} />
      {controls.map(id => {
        if (!state.loadout.includes(id)) return null;
        const left = id === 'optic' ? 0 : state[id];
        return (
          <Button key={id} id={id} pressed={id === 'optic' ? state.optic : state.aim === id}
            disabled={id === 'optic' ? !state.available : !state.canAim || !!left}
            onClick={() => dispatch(id)}>
            <ShiftIcon name={id} /><span>{left ? left + ' с' : gear[id]}</span>
          </Button>
        );
      })}
    </div>
  );
}

export function QuietButton({quiet, disabled, onClick}: {quiet:boolean; disabled:boolean; onClick:()=>void}) {
  return <Button id="quiet" pressed={quiet} disabled={disabled} onClick={onClick}>
    <ShiftIcon name={disabled ? 'lock' : 'quiet'} />
    <span className="quiet-label">Тихо<span className="quiet-switch" aria-hidden="true" /></span>
  </Button>;
}
