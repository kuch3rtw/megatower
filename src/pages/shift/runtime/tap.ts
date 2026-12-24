import { onSign, receivingSign } from '../receiving-sign';
import { portal, dist, fixtures, hitPanel, names, pt, relay, type InteractionId, type Item, type Game, type Point } from '../../../entities/shift';
import { doorwayStep, hitsCase, vaultFloor } from '../vaultTap';
import { ventHit, ventScreen } from '../ventilation';
import { describe } from '../ui/context/items';
import type { ShiftSession, Sync, View } from './session';

export type Picking = Pick<View, 'camera' | 'floor' | 'hit' | 'hitGuard' | 'hitsReceiving' | 'hitsVaultReader' | 'screen'>;

export type Press = { p: Point; origin: Point; pressedGuard: ReturnType<View['hitGuard']> };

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

export function sceneTarget(g: Game, view: Picking, { p, origin, pressedGuard }: Press, paused: boolean) {
  const { camera, floor, hit, hitGuard, hitsReceiving, hitsVaultReader, screen } = view;
  // The fixed reader takes precedence even when a guard stands at the post.
  if (hitsVaultReader(g, p)) return { id: 'door' } as const;
  if (hitsReceiving(g, p)) return { receiving: true } as const;
  const guard = pressedGuard || hitGuard(g, p);
  if (guard) return { guard };
  if (g.door10.inside) {
    const panel = hitPanel(g, p, screen, camera.s);
    if (panel) return { id: panel.id };
    if (!g.zone.receiving) return { cell: floor(p) };
  }
  const picked = hit(g, p);
  if (picked === null) return { scenery: true } as const;
  const id = picked ?? (hitsCase(g, origin, screen, camera.s) ? 'case' : undefined);
  if (id) return { id };
  if (g.door10.inside) return { cell: floor(p) };
  const cell = floor(p);
  const q = doorwayStep(g, cell, p, screen, camera.s, paused) ?? cell;
  // Keep the walkable cell behind the load usable even inside the stop radius.
  if (g.player.route.length && !paused && dist(p, screen(g.player.pos, 1 + g.lift.platformHeight)) < 17 &&
      !g.targets.near('lift', q) && !vaultFloor(g, q)) return { stop: true } as const;
  return { cell: q };
}

export function createTap(state: Pick<ShiftSession, 'game' | 'paused' | 'aim' | 'choice' | 'inspectTen'>,
  view: Picking,
  detail: HTMLElement, sync: Sync, finish: () => void) {
  const { camera, floor, hit, hitsReceiving, screen } = view;
  function offset(p: Point, base: Point) {
    return pt((p.x - base.x) / camera.s, (p.y - base.y) / camera.s);
  }
  return function tap(p: Point, origin: Point, pressedGuard: ReturnType<View['hitGuard']>) {
    const { game: g, aim, paused } = state;
    if (state.choice) {
      // A highlighted badge is a direct link from a lock to its owner.
      const id = state.choice.id;
      const owner = id === '10' ? 'watch' : id === 'door' || id === 'case' ? 'patrol' : undefined;
      state.choice = undefined;
      if (!owner || (pressedGuard || view.hitGuard(g, p)) !== owner) {
        sync();
        return;
      }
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
      const target = sceneTarget(g, view, { p, origin, pressedGuard }, paused);
      if (target.guard) {
        const npc = target.guard === 'watch' ? g.watch : g.patrolGuard;
        if (npc && npc.inside === g.door10.inside) state.choice = {
          room: 'guard', id: target.guard, inside: npc.inside, position: npc.pos,
          cell: floor(p), offset: pt(0, 0),
        };
      } else {
        const id = target.receiving ? '10' : target.id;
        if (id && !g.passages.transit && !g.player.hidden) {
          const sign = id === '10' && !g.door10.inside && onSign(p, receivingSign(screen, camera.s));
          const projected = sign ? g.door10.landing : view.floor(p);
          const floorCell = g.door10.inside ? projected : doorwayStep(g, projected, p, screen, camera.s, paused) ?? projected;
          const cell = walkDestination(g, id, floorCell, paused);
          const base = screen(cell);
          state.choice = {
            room: g.door10.inside ? 'bay' : 'hall', id, cell,
            position: id === '10' ? g.door10.landing : fixtures[id].def.at(g),
            offset: offset(sign ? screen(portal, 1.2) : p, base),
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
    state.inspectTen = !aim && hitsReceiving(g, p);
    if (state.inspectTen) {
      g.player.select(undefined);
      detail.className = '';
      detail.textContent = 'Дверь 10 · Нужен пропуск дежурного в голубом';
      sync();
      return;
    }
    if (!g.started) {
      const focus = hit(g, p) ?? undefined;
      g.player.select(focus);
      detail.scrollTop = 0;
      detail.className = focus ? '' : 'advice';
      if (focus)
        detail.textContent =
          names[focus] + ' · ' + (focus === 'case' ? 'Для входа нужна карта №09' : describe[focus]);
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
