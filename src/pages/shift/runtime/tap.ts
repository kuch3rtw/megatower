import { walkHoldLabel } from '../../../shared/ren/walk-hold';
import type { ShiftRen } from './ren';
import { onSign, receivingSign } from '../receiving-sign';
import { portal, dist, fixtures, hitPanel, names, pt, relay, type InteractionId, type Item, type Game, type Point } from '../../../entities/shift';
import { doorwayStep, hitsCase } from '../vaultTap';
import { ventHit, ventScreen } from '../ventilation';
import { inspectItem } from '../ui/context/items';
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
  if (picked === null) {
    // Opaque scenery hides other controls, but the floor behind it can be reachable.
    const { cell } = heldDestination(g, view, p, paused);
    return cell ? { cell } : { scenery: true } as const;
  }
  const id = picked ?? (hitsCase(g, origin, screen, camera.s) ? 'case' : undefined);
  if (id) return { id };
  if (g.door10.inside) return { cell: floor(p) };
  const cell = floor(p);
  const q = doorwayStep(g, cell, p, screen, camera.s, paused) ?? cell;
  return { cell: q };
}

// Once a floor hold starts, sliding across a sprite can only select a floor
// cell. Never dispatch a tap to a guard, a door or an item on release.
export function heldDestination(g: Game, view: Picking, p: Point, paused: boolean) {
  const { camera, floor, screen } = view;
  let cell: Point | undefined;
  if (camera.contains(p)) {
    if (g.ventilation.inside) {
      const target = ventHit(camera, g, p);
      if (typeof target === 'object') cell = target;
    } else {
      const q = floor(p);
      cell = g.door10.inside ? q : doorwayStep(g, q, p, screen, camera.s, paused) ?? q;
    }
  }
  const steps = cell && g.player.planWalk(cell, paused);
  return { cell: steps ? cell : undefined, cursor: cell, steps, blocked: !steps,
    label: walkHoldLabel(!!steps) };
}

export function createTap(state: Pick<ShiftSession, 'game' | 'paused' | 'aim' | 'choice' | 'inspectPass' | 'inspection'>,
  view: Picking,
  detail: HTMLElement, sync: Sync, controls: Pick<ShiftRen, 'move'>) {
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
      } else if (target) controls.move(target);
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
        if (id && g.passages.transit && !g.passages.waitingInside) return;
        if (id === 'case' && g.cargo.parcel.kind === 'home' && g.vault.canOperateVault) {
          g.actions.interact('case', paused);
        } else if (id) {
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
        } else if (target.cell) controls.move(target.cell);
      }
      sync();
      return;
    }
    if (!g.started) {
      const doorTen = hitsReceiving(g, p);
      const reader = view.hitsVaultReader(g, p);
      const guard = !doorTen && !reader && (pressedGuard || view.hitGuard(g, p));
      const top = screen(g.player.pos, 2.05 + g.lift.platformHeight);
      const bottom = screen(g.player.pos, .5 + g.lift.platformHeight);
      const ren = !doorTen && !reader && !guard &&
        dist(p, pt(top.x, Math.max(top.y, Math.min(bottom.y, p.y)))) < Math.max(10, 47 * camera.s);
      const focus = doorTen || guard || ren ? undefined : reader ? 'door' : hit(g, p) ?? undefined;
      state.inspectPass = doorTen || guard === 'watch' ? '10' : guard === 'patrol' ? '09' : undefined;
      g.player.select(focus);
      detail.scrollTop = 0;
      detail.className = focus || state.inspectPass || ren ? '' : 'advice';
      const title = doorTen ? 'Дверь №10 · Приёмка' : guard === 'watch' ? 'Дежурный · №10'
        : guard ? 'Патрульный · №09' : ren ? 'Рэн' : focus ? names[focus] : '';
      const hint = doorTen ? 'Пропуск у дежурного в голубом'
        : guard ? 'В вылазке коснись охранника. Карту можно украсть со спины'
        : ren ? 'В режиме «Тихо» можно подкрасться со спины' : focus ? inspectItem(focus) : '';
      const cell = floor(p);
      state.inspection = title ? { title, detail: hint, cell, offset: offset(p, screen(cell)), guard: guard || undefined, hero: ren } : undefined;
      detail.textContent = title ? title + ' · ' + hint : 'Нажми «Начать вылазку», затем коснись пола, чтобы Рэн пошёл туда.';
      sync();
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
