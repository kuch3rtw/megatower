import { dist, fixtures, hitPanel, names, type Point } from '../../../entities/shift';
import { hitsCart } from '../projection';
import { doorwayStep, hitsCase, vaultFloor } from '../vaultTap';
import { ventHit } from '../ventilation';
import { describe } from '../ui/context/items';
import type { ShiftSession, Sync, View } from './session';

type Picking = Pick<View, 'camera' | 'floor' | 'hit' | 'hitsCard' | 'hitsReceiving' | 'hitsVaultReader' | 'screen'>;

export function createTap(state: Pick<ShiftSession, 'game' | 'paused' | 'aim'>,
  { camera, floor, hit, hitsCard, hitsReceiving, hitsVaultReader, screen }: Picking,
  detail: HTMLElement, sync: Sync, finish: () => void) {
  return function tap(p: Point, origin: Point, pressedCard: boolean) {
    const { game: g, aim, paused } = state;
    if (g.locked || g.ventilation.changingFloor || g.door10.progress < 1) return;
    if (g.ventilation.inside) {
      const target = ventHit(camera, g, p);
      if (typeof target === 'string') g.ventilation.operate(target, paused);
      else if (target) g.player.go(target, paused);
      sync();
      return;
    }
    // The fixed reader takes precedence even when a guard stands at the post.
    if (!aim && g.started && hitsVaultReader(g, p)) {
      fixtures.door.activate(g, paused);
      sync();
      return;
    }
    if (!aim && hitsReceiving(g, p)) {
      if (g.started) g.transfer.approach(paused);
      else {
        detail.className = '';
        detail.textContent = 'Дверь 10 · Нужен пропуск дежурного в голубом';
      }
      sync();
      return;
    }
    if (!paused && !aim && g.watch?.canSteal(g) &&
        dist(p, screen(g.watch.pos, 1.15)) < Math.max(15, 86 * camera.s)) {
      g.watch.steal(g);
      sync();
      return;
    }
    const panel = !aim && hitPanel(g, p, screen, camera.s);
    if (panel) {
      panel.activate(g, paused);
      sync();
      return;
    }
    if (g.door10.inside && !g.zone.receiving) {
      g.player.go(floor(p), paused);
      sync();
      return;
    }
    if (!g.started) {
      const focus = hit(g, p);
      g.player.select(focus);
      detail.scrollTop = 0;
      detail.className = focus ? '' : 'advice';
      if (focus)
        detail.textContent =
          names[focus] + ' · ' + (focus === 'case' ? 'Забери кейс и вернись с ним в лифт' : describe[focus]);
      else detail.textContent = 'Нажми «Начать вылазку», затем коснись пола, чтобы Рэн пошёл туда.';
      return;
    }
    // A small release drift off the latch must not send Ren behind the case.
    const id = hit(g, p, aim === 'magnet') ?? (hitsCase(g, origin, screen, camera.s) ? 'case' : undefined);
    if (aim === 'blink') {
      if (g.equipment.blink(floor(p))) state.aim = '';
    } else if (aim === 'magnet') {
      if (id && g.actions.use(id, true)) state.aim = '';
      else if (!id) g.events.note('Наведи магнит на металл', 'advice');
    } else if (g.door10.inside) {
      if (id) fixtures[id].activate(g, paused);
      else g.player.go(floor(p), paused);
    } else if (!paused && (pressedCard || hitsCard(g, p))) {
      g.theft.request();
    } else if (id) {
      fixtures[id].activate(g, paused);
      if (g.outcome) finish();
    } else {
      const cell = floor(p);
      const q = doorwayStep(g, cell, p, screen, camera.s, paused) ?? cell;
      // At overview scale Ren's tap-to-stop radius can span a walkable cell
      // behind the load. Keep that cell usable for changing course mid-step.
      if (
        g.player.route.length &&
        !paused &&
        dist(p, screen(g.player.pos, 1 + g.lift.platformHeight)) < 17 &&
        !vaultFloor(g, q) &&
        !hitsCart(p, screen(g.props.cart), camera.s, true)
      )
        g.player.stop();
      else g.player.go(q, paused);
    }
    sync();
  };
}
