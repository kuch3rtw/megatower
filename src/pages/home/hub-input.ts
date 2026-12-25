import type { SelfMenu } from '../../shared/ren/controls';
import type { HubRen } from './hub-ren';
import { bindPointerTap } from '../../shared/lib/pointer-tap';
import type { createSilhouette } from '../../shared/ren/tap';
import type { createRenMenu } from '../../shared/ren/menu';
import { project } from '../lab/camera';
import type { Cell } from '../lab/path';
import { hitsServiceDoor } from '../lab/service-door';
import { hatch } from './duct';
import { plantFrame } from './duct-view';
import { marker, sideDoor } from './exit-controls';
import type { createFixtureActions } from './fixture-actions';
import { actions, fixtureAt, focus, names, type Fixture } from './furnishings';
import { approach, rooms, type Exit } from './route';

type View = {
  index: number; left: number; top: number; scale: number;
  displaced: boolean; doorFaded: boolean;
};
type Travel = { pick(point: Cell, commit?: boolean): void; cancel(): void };
type Input = {
  view(): View;
  blocked(): boolean;
  travel(): Travel | undefined;
  walk(): { readonly pos: Cell; readonly moving: boolean };
  silhouette: Pick<ReturnType<typeof createSilhouette>, 'hit' | 'anchor'>;
  fixtures: Pick<ReturnType<typeof createFixtureActions>, 'state' | 'menu'>;
  menu: Pick<ReturnType<typeof createRenMenu>, 'open'>;
  preview(target?: Cell | Exit): void;
  ren: Pick<HubRen, 'move' | 'interact' | 'pressSelf' | 'self'>;
};

function pickWalk({ index, displaced, doorFaded }: View, u: number, v: number): Cell | Exit {
  const area = rooms[index];
  const vent = hatch(index);
  if (vent) {
    if (plantFrame(index, Number(displaced))?.hit(u, v)) {
      return { ...approach(area), to: index, movePlant: true, label: displaced ? 'Задвинуть' : 'Сдвинуть' };
    }
    const [x, y] = marker(index, vent);
    if (displaced && Math.abs(u - x) + 2 * Math.abs(v - y) <= 128) return vent;
  }
  const exit = area.exits.find(e => {
    if (index === 0 && doorFaded) return false;
    if (sideDoor(index, e)) return hitsServiceDoor(area, e.to > index ? area.columns : 0, e.y, u, v);
    const [a, b] = marker(index, e);
    const elevation = b + (u - a) / 2 - v;
    return Math.abs(u - a) < 128 && elevation >= -12 && elevation < (index === 3 ? 465 : 122);
  });
  if (exit) return exit;
  const [a, b] = project(area, 0, 0);
  return { x: Math.floor((u - a) / 256 + (v - b) / 128), y: Math.floor((v - b) / 128 - (u - a) / 256) };
}

export function bindHubInput(canvas: HTMLCanvasElement, nav: HTMLElement, input: Input, signal: AbortSignal) {
  function openMenu(id?: Fixture, self?: SelfMenu) {
    const bounds = canvas.getBoundingClientRect();
    const y = document.querySelector('header')!.getBoundingClientRect().bottom;
    const frame = { x: bounds.x, y, width: bounds.width, height: bounds.bottom - y };
    const avoid = Array.from(nav.children);
    const { pos, moving } = input.walk();
    if (id) {
      const { left, top, scale } = input.view();
      const [u, v] = focus(id);
      input.menu.open({ x: bounds.x + left + u * scale, y: bounds.y + top + v * scale, scale },
        { frame, avoid, ...input.fixtures.menu(id, pos, moving) });
    } else if (self) {
      const anchor = input.silhouette.anchor(self.quiet);
      input.menu.open({ ...anchor, x: bounds.x + anchor.x, y: bounds.y + anchor.y },
        { frame, avoid, ...self });
    }
  }

  function begin(point: Cell) {
    if (input.blocked()) return;
    const travel = input.travel();
    if (travel) {
      travel.pick(point);
      return () => travel.pick(point, true);
    }
    if (input.silhouette.hit(point)) {
      const command = input.ren.pressSelf();
      if (!command) return;
      return () => input.ren.self(command, options => openMenu(input.fixtures.state.current, options));
    }
    const view = input.view();
    const u = (point.x - view.left) / view.scale, v = (point.y - view.top) / view.scale;
    const id = view.index === 0 && fixtureAt(u, v, input.fixtures.state.slide);
    if (id) {
      input.preview({ ...actions[id].at, label: names[id], to: view.index });
      return () => openMenu(id);
    }
    const target = pickWalk(view, u, v);
    input.preview(target);
    return () => 'to' in target ? input.ren.interact({ to: target, goal: target }) : input.ren.move(target);
  }

  return bindPointerTap(canvas, begin, () => {
    input.preview();
    input.travel()?.cancel();
  }, signal);
}
