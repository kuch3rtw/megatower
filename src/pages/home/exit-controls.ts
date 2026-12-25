import { crawlPath } from '../../shared/ui/crawl-icon';
import { project } from '../lab/camera';
import { hatch } from './duct';
import { rooms, type Exit } from './route';

export const sideDoor = (index: number, exit: Exit) => Math.max(index, exit.to) <= 2;

export function marker(index: number, exit: Exit) {
  const area = rooms[index];
  if (exit.duct) return project(area, exit.x + .5, exit.y + .5);
  return sideDoor(index, exit)
    ? project(area, exit.to < index ? 0 : area.columns, exit.y + 1)
    : project(area, exit.x + 1, index === 2 ? area.rows : 0);
}

function exitButton(exit: Exit, index: number) {
  const button = document.createElement('button');
  button.className = exit.duct ? 'duct' : exit.to < index ? 'back' : '';
  button.textContent = exit.duct ? exit.label : exit.to < index ? '← ' + exit.label : exit.label + ' →';
  if (exit.duct) {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 32 32');
    icon.setAttribute('aria-hidden', 'true');
    const arrow = document.createElementNS(icon.namespaceURI, 'path');
    arrow.setAttribute('d', crawlPath);
    icon.append(arrow);
    button.prepend(icon);
  }
  return button;
}

export function createExitControls(nav: HTMLElement, preview: (exit?: Exit) => void, choose: (exit: Exit) => void) {
  type View = { w: number; h: number; left: number; top: number; scale: number };
  let index = 0;
  let exits: readonly Exit[] = [];
  const clear = () => preview();
  function show(room: number, revealed: boolean) {
    index = room;
    exits = rooms[index].exits;
    const door = revealed && hatch(index);
    if (door) exits = [...exits, door];
    nav.hidden = false;
    nav.replaceChildren();
    for (const exit of exits) {
      const button = exitButton(exit, index);
      button.onpointerdown = e => {
        if (e.isPrimary && e.button === 0) preview(exit);
      };
      button.onpointerup = button.onpointercancel = button.onpointerleave = clear;
      button.onclick = () => choose(exit);
      nav.append(button);
    }
  }

  function layout({ w, h, left, top, scale }: View) {
    for (let i = 0; i < nav.children.length; i++) {
      const button = nav.children[i] as HTMLElement;
      const exit = exits[i];
      const [u, v] = marker(index, exit);
      let x = left + scale * u;
      // The short front edge in the quarters carries two adjacent controls.
      const door = nav.firstElementChild as HTMLElement;
      if (exit.duct && index === 0) x = Math.min(x, door.offsetLeft - (door.offsetWidth + button.offsetWidth) / 2 - 8);
      button.style.left = Math.max(button.offsetWidth / 2 + 4, Math.min(w - button.offsetWidth / 2 - 4, x)) + 'px';
      if (exit.duct) {
        button.style.top = index === 0 ? door.style.top : Math.min(h - button.offsetHeight, top + scale * (v + 178)) + 'px';
        continue;
      }
      const recessed = index === 3 || exit.to < index;
      button.style.top = Math.max(0, Math.min(h - 40, top + scale * (v + (recessed ? -465 : 85)) - (recessed ? 36 : 0))) + 'px';
    }
  }
  return { show, layout };
}
