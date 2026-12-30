import { ShiftIcon, type HintMode } from '../../../entities/shift';
import { Button } from '../../../shared/ui/Button';
import { createSnapshot } from '../../../shared/lib/snapshot';

type ToolbarState = {
  ready: boolean;
  playing: boolean;
  enlarged: boolean;
  sound: boolean;
  paused: boolean;
  mode: HintMode;
  zoomLabel?: string;
  actions?: {
    hints: (mode: HintMode) => void;
    map: () => void;
    zoom: () => void;
    sound: () => void;
    history: () => void;
    help: () => void;
    pause: () => void;
  };
};
export const initialToolbar: ToolbarState = {
  ready: false, playing: false, enlarged: false, sound: false, paused: false, mode: 'full',
};
export const toolbar = createSnapshot<ToolbarState>(initialToolbar);

export function Toolbar() {
  const { ready, playing, enlarged, sound, paused, mode, zoomLabel, actions } = toolbar.useSnapshot();
  return (
    <div className="tools">
      <label className="hint-picker">
        Советы
        <strong id="hint-label">{{ full: 'Все', minimal: 'Мин.', off: 'Нет' }[mode]}</strong>
        <select id="hint-mode" aria-label="Режим подсказок" value={mode}
          onChange={event => actions?.hints(event.target.value as HintMode)}>
          <option value="full">Полный</option>
          <option value="minimal">Минимальный</option>
          <option value="off">Без подсказок</option>
        </select>
      </label>
      <Button id="map" aria-label="Карта помещений" disabled={!ready} onClick={actions?.map}>Карта</Button>
      <Button id="zoom" aria-label={zoomLabel ?? (enlarged ? 'Весь склад' : 'Приблизить склад')} pressed={enlarged} onClick={actions?.zoom}>
        <ShiftIcon name={enlarged ? 'minus' : 'zoom'} />
      </Button>
      <Button id="sound" aria-label="Звук" pressed={sound} onClick={actions?.sound}>
        <ShiftIcon name={sound ? 'sound' : 'muted'} />
      </Button>
      <Button id="history" aria-label="История попыток" onClick={actions?.history}><ShiftIcon name="history" /></Button>
      <Button id="help" aria-label="Как играть" onClick={actions?.help}><ShiftIcon name="help" /></Button>
      <Button id="pause" aria-label={paused ? 'Продолжить' : 'Пауза'} hidden={!playing} pressed={paused} onClick={actions?.pause}>
        <ShiftIcon name={paused ? 'play' : 'pause'} />
      </Button>
    </div>
  );
}

export function MissionHeader({area}: {area:string}) {
  return <header>
    <a className="brand" href="./" aria-label="Вернуться в меню">
      <svg viewBox="0 0 32 32">
        <path fill="currentColor" d="M2 25V9l6-3v16zm10 3V5l6-3v23zm10-5V10l6 3v13z" />
      </svg>
      ← Меню <span>/ {area}</span>
    </a>
    <Toolbar />
  </header>;
}
