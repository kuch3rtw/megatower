import type { createRenMenu } from '../../../shared/ren/menu';
import { createOrientation } from '../orientation';
import { createAccessFocus, createCargoFocus } from '../access';
import { updateActionArc } from './action-arc';
import { type Intent, previewTap, previewItem, previewVent } from './intent';
import { isItem, type Press } from './tap';
import { pace, shows, type Point, type Item } from '../../../entities/shift';
import type { SessionSound } from '../sound';
import type { ShiftSession, View, Sync, Zoom } from './session';

const receivingSounds = new Set(['step', 'alarm', 'siren', 'dispatch', 'coin', 'impact', 'vent', 'terminal', 'cart', 'power']);

type Gestures = { zoomTo: Zoom; cancel(): void; readonly selection?: Intent; readonly throwAt?: Point; readonly pressed?: Item; readonly press?: Press };

export function createFrame(state: ShiftSession, view: View,
  gestures: Gestures, menu: ReturnType<typeof createRenMenu>, dialog: Pick<HTMLDialogElement, 'open'>, sync: Sync, finish: () => void,
  audio: Pick<SessionSound, 'motor' | 'step' | 'cue'>, sample?: (now: number, continuous: boolean) => void) {
  const { camera, draw } = view;
  const orientation = createOrientation();
  const accessFocus = createAccessFocus();
  const cargoFocus = createCargoFocus();
  return function frame(now: number, dt: number) {
    const { game: g, paused, previous, lesson, hintMode, history: { guide } } = state;
    const selection = gestures.selection;
    const frozen = paused || !!selection;
    if (g.started && !frozen && !g.outcome && !dialog.open && !document.hidden) {
      const inside = g.door10.inside, below = g.ventilation.inside;
      const progress = g.door10.blend;
      g.advanceFrame(dt * pace);
      if ((camera.zoom !== 1 || camera.shifted) && (inside !== g.door10.inside || progress < 1)) {
        const remaining = inside === g.door10.inside ? 1 - progress : 1;
        const fraction = Math.min(1, (1 - g.door10.blend) / remaining);
        if (camera.shifted) camera.easePan(1-fraction);
        if (camera.zoom !== 1 || !fraction) gestures.zoomTo(1 + (camera.zoom - 1) * fraction);
      }
      if (inside !== g.door10.inside || below !== g.ventilation.inside) {
        state.aim = '';
        gestures.cancel();
      }
      if (g.outcome) finish();
    }
    audio.motor(g.lift.moving && !frozen && !dialog.open);
    for (const sound of g.events.audio) {
      if (g.door10.inside && !receivingSounds.has(sound)) continue;
      if (sound === 'step') {
        const { changingFloor, inside } = g.ventilation;
        audio.step(changingFloor || inside || g.player.pos.y === 5, !changingFloor && (g.player.quiet || inside));
      } else audio.cue(sound);
    }
    g.events.clearAudio();
    if ((g.lift.departing || g.ventilation.changingFloor) && !frozen) {
      const wasShifted = camera.shifted;
      if (wasShifted) camera.easePan(Math.min(1,dt*12));
      if (camera.zoom !== 1) {
        const delta = camera.zoom - 1;
        gestures.zoomTo(1 + Math.sign(delta) * Math.max(0, Math.abs(delta) - dt*2.35));
      } else if (wasShifted && !camera.shifted) gestures.zoomTo(1);
    }
    const { aim } = state;
    const { throwAt, pressed, press } = gestures;
    const hint = lesson.update(
      g,
      guide && !g.chase.local && g.zone.warehouse && !g.locked && !g.security.alarm && !paused && !aim && !throwAt,
    );
    if (g.locked || paused || dialog.open || g.player.route.length) menu.close();
    const showAdvice = !selection && !menu.layout && shows(hintMode, 'advice');
    const arc = updateActionArc(state, view);
    const choice = state.choice;
    const holding = press && g.started && (!g.passages.transit || g.passages.waitingInside) && !g.player.hidden;
    const selected = pressed === 'rail' || pressed === 'tunnel' ? pressed : g.player.focus;
    const focus = choice?.id ?? selected;
    const pass = !g.started && state.inspectPass ? state.inspectPass : focus === '10' ? '10' :
      focus === 'door' || (focus === 'case' && g.cargo.behindDoor) ? '09' : undefined;
    state.access = accessFocus(g, pass, !!choice);
    const cargo = cargoFocus(g);
    state.goal = showAdvice && !choice && !aim && !holding && !state.access ? cargo : undefined;
    const guiding = !!state.goal || !!state.access;
    sync(guiding ? undefined : hint, true);
    draw(g, now, {
      arc: arc ?? menu.layout, access: pass ? state.access : undefined, effect: choice?.effect,
      intro: orientation(g, showAdvice && !guiding && !g.theft.pending && !aim && !choice && !holding && !paused),
      selection,
      preview: choice && arc
        ? () => {
          if (choice.room === 'guard') {
            const here = choice.plan?.near && choice.preview !== 'walk';
            return { label: '', steps: here ? undefined : arc.steps, guard: choice.plan, walkOnly: choice.preview === 'walk' };
          }
          if (choice.preview !== 'use') return { label: '', steps: arc.steps };
          return choice.room === 'vent' ? previewVent(g, choice.id, paused) : previewItem(g, choice.id, paused);
        }
        : holding ? () => previewTap(g, view, press, paused) : undefined,
      selected: selection ? undefined : choice?.room === 'hall' && choice.id !== '10' && isItem(choice.id) ? choice.id : selected,
      aim, trail: previous, throwAt, showAdvice,
      hint: showAdvice && !guiding ? hint : undefined,
      feedback: shows(hintMode, 'feedback'),
    });
    const continuous = !frozen && !dialog.open && !g.outcome;
    sample?.(now, continuous);
    return continuous;
  };
}
