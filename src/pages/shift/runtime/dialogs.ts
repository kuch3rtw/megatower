import { resultText, seconds, type Point } from '../../../entities/shift';
import { saveGuide, saveHistory, type Run } from '../api/history';
import { dialogView, type Screen } from '../ui/Dialogs';
import type { Reset, ShiftSession } from './session';

export function createDialogs(state: Pick<ShiftSession, 'game' | 'previous' | 'practice' | 'history' | 'hintMode'>,
  dialog: HTMLDialogElement, reset: Reset, invalidate: () => void) {
  const historyState = state.history;
  function setGuide(on: boolean) {
    historyState.guide = on;
    saveGuide(on);
  }
  function save() {
    if (!saveHistory(historyState.runs)) state.game.events.note('История доступна до закрытия страницы', 'system');
  }
  function close() {
    dialog.close();
    dialogView.publish({ title: '' });
  }
  function modal(title: string, screen: Screen) {
    invalidate();
    dialog.classList.remove('hit');
    dialog.classList.toggle('map', screen.kind === 'map');
    dialogView.publish({ title, screen, actions: { reset, dismiss, compare, previous: state.previous } });
    if (!dialog.open) dialog.showModal();
  }
  function dismiss() {
    close();
    invalidate();
    if (state.game.outcome) reset(false);
  }
  function compare(trail: Point[]) {
    state.previous = state.previous === trail ? undefined : trail;
    dismiss();
    if (state.previous) state.game.events.note('Прошлый путь отмечен сиреневым', 'system');
  }
  function history() {
    modal('История попыток', { kind: 'history', runs: historyState.runs });
  }
  const openMap = () => modal('Карта помещений', { kind: 'map', game: state.game, canStart: !state.game.started || !!state.practice });
  const help = () => modal('Тихий груз', {
    kind: 'help', guide: historyState.guide, toggle: () => { setGuide(!historyState.guide); dismiss(); },
  });
  function finish(autoReturn=false) {
    const { game: g, practice, hintMode } = state;
    if (practice) {
      modal(g.outcome === 'won' ? 'Груз доставлен' : 'Тест завершён', {
        kind: 'practice', room: practice, reason: g.reason || 'Тестовая попытка завершена',
      });
      return;
    }
    const r: Run = {
      time: seconds(g.time),
      won: g.outcome === 'won',
      cargo: g.cargo.carried,
      loadout: g.loadout,
      armor: g.armored,
      trail: g.player.trail,
      seen: g.vision.seen,
      used: [...g.events.used],
    };
    historyState.runs = [r, ...historyState.runs].slice(0, 20);
    if (r.won && historyState.guide) setGuide(false);
    save();
    if (r.won && autoReturn) return;
    modal(r.won ? (r.seen ? 'Груз доставлен' : 'Чистая работа') : g.chase.detained ? 'Рэн задержан' : 'Рэн пойман', {
      kind: 'result', run: r, last: historyState.runs[1], history, message: resultText(g, hintMode),
      rate: rating => { r.rating = rating; save(); },
    });
    if (!r.won && g.aim.fired?.t === g.time) dialog.classList.add('hit');
  }

  return { close, history, help, openMap, finish };
}
