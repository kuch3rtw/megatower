import { dist, fixtures, hitPanel, names, pt, relay, type InteractionId, type Item, type Game, type Point } from '../../../entities/shift';
import { hitsCart } from '../projection';
import { doorwayStep, hitsCase, vaultFloor } from '../vaultTap';
import { ventHit, ventScreen } from '../ventilation';
import { describe } from '../ui/context/items';
import type { ShiftSession, Sync, View } from './session';

export type Picking = Pick<View, 'camera' | 'floor' | 'hit' | 'hitsCard' | 'hitsReceiving' | 'hitsVaultReader' | 'screen'>;

export type Press = { p: Point; origin: Point; pressedCard: boolean };

export function isItem(id: InteractionId): id is Item {
  return id in names;
}

// A tall sprite can project onto a wall or outside the room. Keep an accessible
// floor tap exact, otherwise borrow only the destination of the approach.
function walkDestination(g: Game, id: InteractionId | '10', cell: Point, paused: boolean) {
  if (g.player.planWalk(cell, paused)) return cell;
  if (id === '10') return g.door10.landing;
  if (!isItem(id)) return fixtures[id].def.at(g);
  const approach = g.actions.planInteraction(id, paused);
  if (approach?.id !== id) return cell;
  return approach.steps.at(-1) ?? cell;
}

export function sceneTarget(g: Game, view: Picking, { p, origin, pressedCard }: Press, paused: boolean) {
  const { camera, floor, hit, hitsCard, hitsReceiving, hitsVaultReader, screen } = view;
  // The fixed reader takes precedence even when a guard stands at the post.
  if (hitsVaultReader(g, p)) return { id: 'door' } as const;
  if (hitsReceiving(g, p)) return { receiving: true } as const;
  if (!paused && g.watch?.canSteal(g) &&
      dist(p, screen(g.watch.pos, 1.15)) < Math.max(15, 86 * camera.s)) return { watch: true } as const;
  if (g.door10.inside) {
    const panel = hitPanel(g, p, screen, camera.s);
    if (panel) return { id: panel.id };
    if (!g.zone.receiving) return { cell: floor(p) };
  }
  if (!g.door10.inside && !paused && (pressedCard || hitsCard(g, p))) return { card: true } as const;
  const id = hit(g, p) ?? (hitsCase(g, origin, screen, camera.s) ? 'case' : undefined);
  if (id) return { id };
  if (g.door10.inside) return { cell: floor(p) };
  if (hitsCart(p, screen(g.props.cart), camera.s, true)) return { id: 'cart' } as const;
  const cell = floor(p);
  const q = doorwayStep(g, cell, p, screen, camera.s, paused) ?? cell;
  // Keep the walkable cell behind the load usable even inside the stop radius.
  if (g.player.route.length && !paused && dist(p, screen(g.player.pos, 1 + g.lift.platformHeight)) < 17 &&
      !vaultFloor(g, q)) return { stop: true } as const;
  return { cell: q };
}

export function createTap(state: Pick<ShiftSession, 'game' | 'paused' | 'aim' | 'choice'>,
  view: Picking,
  detail: HTMLElement, sync: Sync, finish: () => void) {
  const { camera, floor, hit, hitsReceiving, screen } = view;
  function offset(p: Point, base: Point) {
    return pt((p.x - base.x) / camera.s, (p.y - base.y) / camera.s);
  }
  return function tap(p: Point, origin: Point, pressedCard: boolean) {
    const { game: g, aim, paused } = state;
    if (state.choice) {
      state.choice = undefined;
      sync();
      return;
    }
    if (g.locked || g.ventilation.changingFloor || g.door10.progress < 1) return;
    if (g.ventilation.inside) {
      const target = ventHit(camera, g, p);
      if (g.devices.cutting) return;
      if (typeof target === 'string') {
        const cell = relay[target];
        state.choice = { room: 'vent', id: target, position: cell, cell, offset: offset(p, ventScreen(screen, cell)) };
      } else if (target) g.player.go(target, paused);
      sync();
      return;
    }
    if (!aim && g.started) {
      const target = sceneTarget(g, view, { p, origin, pressedCard }, paused);
      if (target.watch) g.watch?.steal(g);
      else if (target.card) g.theft.request();
      else {
        const id = target.receiving ? '10' : target.id;
        if (id && !g.passages.transit && !g.player.hidden) {
          const projected = view.floor(p);
          const floorCell = g.door10.inside ? projected : doorwayStep(g, projected, p, screen, camera.s, paused) ?? projected;
          const cell = walkDestination(g, id, floorCell, paused);
          const base = screen(cell);
          state.choice = {
            room: g.door10.inside ? 'bay' : 'hall', id, cell,
            position: id === '10' ? g.door10.landing : fixtures[id].def.at(g),
            offset: offset(p, base),
          };
        } else if (target.receiving) g.transfer.approach(paused);
        else if (target.id) {
          fixtures[target.id].activate(g, paused);
          if (g.outcome) finish();
        } else if (target.stop) g.player.stop();
        else if (target.cell) g.player.go(target.cell, paused);
      }
      sync();
      return;
    }
    if (!aim && hitsReceiving(g, p)) {
      detail.className = '';
      detail.textContent = 'Дверь 10 · Нужен пропуск дежурного в голубом';
      sync();
      return;
    }
    if (!g.started) {
      const focus = hit(g, p) ?? (hitsCart(p, screen(g.props.cart), camera.s, true) ? 'cart' : undefined);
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
    }
    sync();
  };
}
