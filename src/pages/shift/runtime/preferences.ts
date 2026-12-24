import { shows, type HintMode } from '../../../entities/shift';
import { toolbar } from '../ui/Toolbar';
import type { ShiftSession } from './session';

export function createPreferences(state: Pick<ShiftSession, 'hintMode' | 'game'>, invalidate: () => void, toggleSound: () => Promise<boolean>, signal: AbortSignal) {
  signal.addEventListener('abort', () => {
    document.body.classList.remove('hide-advice', 'hide-feedback');
  }, { once: true });
  function hints(mode: HintMode) {
    state.hintMode = mode;
    toolbar.publish({ ...toolbar.read(), mode });
    document.body.classList.toggle('hide-advice', !shows(mode, 'advice'));
    document.body.classList.toggle('hide-feedback', !shows(mode, 'feedback'));
    invalidate();
  }
  async function sound() {
    try {
      const on = await toggleSound();
      if (!signal.aborted) toolbar.publish({ ...toolbar.read(), sound: on });
    } catch {
      if (!signal.aborted) state.game.events.note('Звук недоступен', 'system');
    }
  }
  return { hints, sound };
}
