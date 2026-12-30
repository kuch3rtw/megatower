import type { CameraInput } from '../../shared/ren/camera-input';
import type { SelfMenu } from '../../shared/ren/controls';
import type { HubWalk } from './hub-walk';
import type { HubRen } from './hub-ren';
import { bindPointerTap } from '../../shared/lib/pointer-tap';
import type { createSilhouette } from '../../shared/ren/tap';
import type { createRenMenu } from '../../shared/ren/menu';
import { project } from '../lab/camera';
import type { Cell } from '../lab/path';
import { hitsServiceDoor } from '../lab/service-door';
import { crawlPath } from '../../shared/ui/crawl-icon';
import { speechIcon, type SpeakerPoint } from './first-job';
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
type Travel = Pick<ReturnType<typeof import('./journey').journey>, 'pick' | 'cancel' | 'selectFloor'>;
type Input = {
  camera: CameraInput;
  view(): View;
  speaker(): SpeakerPoint | undefined;
  speech: HTMLButtonElement;
  blocked(): boolean;
  travel(): Travel | undefined;
  walk(): Pick<HubWalk, 'pos' | 'moving' | 'steer' | 'clearPreview'>;
  silhouette: Pick<ReturnType<typeof createSilhouette>, 'hit' | 'anchor'>;
  fixtures: Pick<ReturnType<typeof createFixtureActions>, 'state' | 'menu'>;
  menu: Pick<ReturnType<typeof createRenMenu>, 'open'>;
  preview(target?: Cell | Exit, selecting?: boolean): void;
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
  return floorCell(index, u, v);
}

function floorCell(index: number, u: number, v: number) {
  const [a, b] = project(rooms[index], 0, 0);
  return { x: Math.floor((u - a) / 256 + (v - b) / 128), y: Math.floor((v - b) / 128 - (u - a) / 256) };
}

export function bindHubInput(canvas: HTMLCanvasElement, nav: HTMLElement, input: Input, signal: AbortSignal) {
  function openMenu({id,self,passage,person}:{id?:Fixture; self?:SelfMenu; passage?:Exit; person?:SpeakerPoint}) {
    const bounds = canvas.getBoundingClientRect();
    const y = document.querySelector('header')!.getBoundingClientRect().bottom;
    const frame = { x: bounds.x, y, width: bounds.width, height: bounds.bottom - y };
    const avoid = Array.from(nav.children);
    const { pos, moving } = input.walk();
    if (person) {
      const {left,top,scale}=input.view();
      const {at,name,who,u,v}=person;
      const nearby=!moving && pos.x===at.x && pos.y===at.y;
      input.menu.open({x:bounds.x+left+u*scale,y:bounds.y+top+v*scale,scale},{
        frame,avoid,quiet:false,
        subject:{title:name,hint:who==='cook' ? 'Кухня Komachi' : 'Дальний стол',action:'Поговорить',walkLabel:'Подойти',icon:speechIcon},
        resume:nearby ? undefined : ()=>input.ren.move(at),
        toggle:()=>input.ren.interact({to:at,goal:who}),
      });
    } else if (passage) {
      const {index,left,top,scale,displaced}=input.view();
      const plant=passage.movePlant;
      const cover=plant && plantFrame(index,Number(displaced));
      const [u,v]=cover ? [cover.left+cover.image.width/2,cover.top+cover.image.height*.29] : marker(index,passage);
      const nearby=!moving && pos.x===passage.x && pos.y===passage.y;
      input.menu.open({x:bounds.x+left+u*scale,y:bounds.y+top+v*scale,scale},{
        frame,avoid,quiet:false,
        subject: {
          title:plant ? 'Кашпо' : 'Лаз',
          hint:plant ? (displaced ? 'У люка' : 'У стены') : passage.label,
          action:plant ? passage.label : 'Проползти',
          walkLabel:'Подойти',
          icon:plant ? 'M4 23h24m-5-5 5 5-5 5M9 18 4 23l5 5M9 6h14l-2 9H11z' : crawlPath,
        },
        resume:nearby ? undefined : ()=>input.ren.move(passage),
        toggle:()=>input.ren.interact({to:passage,goal:passage}),
      });
    } else if (id) {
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

  let trail: Cell[] | undefined;
  function select(p: Cell) {
    const { index, left, top, scale } = input.view();
    const cell = floorCell(index, (p.x-left)/scale, (p.y-top)/scale);
    const steps = input.walk().steer(cell, trail);
    input.preview(cell, true);
    if (!steps) return;
    trail = steps;
    return () => input.ren.move(cell, steps);
  }

  function begin(point: Cell) {
    if (input.blocked()) return;
    const travel = input.travel();
    if (travel) {
      const floor = travel.pick(point);
      const commit = () => travel.pick(point, true);
      return floor ? { commit, select: travel.selectFloor } : commit;
    }
    if (input.silhouette.hit(point)) {
      const command = input.ren.pressSelf();
      if (!command) return;
      return () => input.ren.self(command, options => openMenu({id:input.fixtures.state.current,self:options}));
    }
    const view = input.view();
    const u = (point.x - view.left) / view.scale, v = (point.y - view.top) / view.scale;
    const person=input.speaker();
    if (person && Math.abs(u-person.u)<103 && v>person.v-127 && v<person.v+117) {
      return { commit: () => openMenu({person}), select };
    }
    const id = view.index === 0 && fixtureAt(u, v, input.fixtures.state.slide);
    if (id) {
      input.preview({ ...actions[id].at, label: names[id], to: view.index });
      return { commit: () => openMenu({id}), select };
    }
    const target = pickWalk(view, u, v);
    if ('to' in target) {
      const commit = target.duct || target.movePlant ? () => openMenu({passage:target})
        : () => input.ren.interact({to:target,goal:target});
      return { commit, select };
    }
    input.preview(target);
    return { commit: () => input.ren.move(target), select };
  }

  input.speech.addEventListener('click',()=>{
    const person=input.speaker();
    if (person && !input.blocked()) openMenu({person});
  },{signal});
  return bindPointerTap(canvas, begin, () => {
    trail = undefined;
    input.walk().clearPreview();
    input.preview();
    input.travel()?.cancel();
  }, signal, input.camera);
}
