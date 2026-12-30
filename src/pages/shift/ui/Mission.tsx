import { accessInfo } from '../access';
import { patrolStatus } from '../../../entities/shift';
import { cloakDuration, message, objective, seconds, shows, type Game, type HintMode } from '../../../entities/shift';
import { createSnapshot } from '../../../shared/lib/snapshot';

const goal = 'Забери кейс К-17 и вернись в лифт';
export const summary = createSnapshot({ full: goal, current: goal, intel: '', danger: false });
export const toast = createSnapshot({ full: 'Прибытие на склад…', current: 'Прибытие на склад…', hidden: false });
const inactive = { phase: '', remaining: '', pace: '', locked: false, cloaked: false };
const warning = createSnapshot(inactive);

function intelText(g: Game, mode: HintMode) {
  if (g.outcome === 'lost') return g.reason;
  if (g.security.alarm) return 'До оцепления · ' + Math.ceil(seconds(g.security.lockdownLeft)) + ' с';
  if (g.patrol.mode === 'watchLift') return patrolStatus(g) + ' · ' + Math.ceil(seconds(g.patrolGuard.wait)) + ' с';
  if (g.patrolGuard.suspicion > 0 && !g.vision.danger && !['report', 'checkExit', 'intercept'].includes(g.patrol.mode)) return 'Вне поля зрения';
  const timed = g.equipment.optic || ['intercept', 'inspect', 'report', 'recover', 'checkDoor', 'seal'].includes(g.patrol.mode);
  return patrolStatus(g, shows(mode, 'advice')) + (timed && g.patrolGuard.wait ? ' · ' + seconds(g.patrolGuard.wait).toFixed(1).replace('.', ',') + ' с' : '');
}

export function updateMission(g: Game, mode: HintMode, options: {
  access?: '09' | '10';
  paused: boolean; descent: boolean; ready: boolean; previous: boolean; stealing: boolean;
}) {
  const { paused, descent, ready, previous, stealing } = options;
  const full = message(g, 'full', ready, previous);
  toast.publish({
    full, current: mode === 'full' ? full : message(g, mode, ready, previous),
    hidden: stealing || (g.vision.danger && g.patrol.mode !== 'aim' && g.time >= g.radio.reportUntil && !g.chase.incoming),
  });
  const cloaked = g.equipment.cloakLeft > 0 && !g.locked;
  const urgent = !!g.chase.local || g.vision.danger || (!!g.watch?.visible && !cloaked);
  const showIntel = g.started && (g.zone.warehouse || g.security.alarm) && !g.lift.departing && !urgent &&
    !cloaked && (g.equipment.optic || g.security.alarm || g.patrol.mode === 'watchLift');
  const access = options.access && !urgent && !g.locked && !g.security.alarm ? accessInfo(g, options.access) : undefined;
  const fullGoal = access?.text ?? objective(g, 'full', descent);
  summary.publish({
    full: fullGoal, current: mode === 'full' ? fullGoal : objective(g, mode, descent),
    intel: showIntel ? intelText(g, mode) : '', danger: g.security.alarm || g.outcome === 'lost',
  });

  const locked = g.patrol.mode === 'aim';
  if (cloaked || locked || (g.vision.danger && (g.ventilation.inside || g.ventilation.changingFloor))) {
    const instruction = g.hatch.searchingBelow ? 'Уйди из луча' : g.vision.canDuckOutOfSight
      ? 'Присядь · «Тихо»' : locked ? 'Найди укрытие' : 'Уйди из поля зрения';
    const remaining = cloaked ? g.equipment.cloakLeft : locked ? g.aim.shot : (1 - g.patrolGuard.suspicion) * g.vision.recognitionTime;
    const duration = cloaked ? cloakDuration : locked ? g.aim.aimDuration : g.vision.recognitionTime;
    // The meter moves every frame. Its text only changes on tenths of a second.
    document.getElementById('warning')!.style.setProperty('--left', String(Math.min(1, remaining / duration)));
    warning.publish({
      locked, cloaked,
      phase: cloaked ? 'Последний шанс' : locked ? 'До выстрела' : 'До обнаружения',
      remaining: (Math.ceil(seconds(remaining) * 10) / 10).toFixed(1).replace('.', ',') + ' с',
      pace: paused ? 'Пауза' : cloaked ? 'Уйди за укрытие' : instruction,
    });
  } else warning.publish(inactive);
  return urgent;
}

// Preserve wrapping and touch positions when the user hides advice.
function paired(full: string, current: string) {
  return {
    className: current ? undefined : 'concealed',
    'data-original': current && current !== full ? full : undefined,
  };
}

export function Toast() {
  const { full, current, hidden } = toast.useSnapshot();
  return <div id="toast" role="status" hidden={hidden} {...paired(full, current)}>
    <span id="toast-text">{current || full}</span>
  </div>;
}

function Warning() {
  const { locked, cloaked, phase, remaining, pace } = warning.useSnapshot();
  return <div id="warning" hidden={!phase} className={[locked && 'locked', cloaked && 'cloaked'].filter(Boolean).join(' ')}>
    <div className="row"><span id="phase">{phase}</span><b id="remaining">{remaining}</b></div>
    <div className="meter"><div /></div>
    <small id="pace">{pace}</small>
  </div>;
}

export function Mission({title = "Тихий груз"}: {title?:string}) {
  const { full, current, intel, danger } = summary.useSnapshot();
  return <div className="summary">
    <div id="intel" hidden={!intel} className={danger ? 'danger' : undefined}>{intel}</div>
    <Warning />
    <h1>{title}</h1>
    <p id="objective" {...paired(full, current)}><span id="goal">{current || full}</span></p>
  </div>;
}
