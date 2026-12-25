import type { SelfMenu } from './controls';
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { ActionArc } from '../ui/ActionArc';
import { arcLayout, positionArc } from '../ui/arc-layout';

type Subject = {
  title:string; hint:string; action:string; icon?:string; walkLabel?:string;
};
type Options = SelfMenu & {
  subject?:Subject;
  frame: Parameters<typeof arcLayout>[1];
  avoid?: Element[];
};

export function createRenMenu(signal?: AbortSignal) {
  const host = document.createElement('div');
  const root = createRoot(host);
  let panel: HTMLElement | undefined;
  let active: ReturnType<typeof arcLayout> | undefined;
  const close = () => {
    if (panel && active) panel.hidden = true;
    active = undefined;
  };
  document.addEventListener('pointerdown', e => {
    if (!host.contains(e.target as Node)) close();
  }, {capture:true,signal});
  window.addEventListener('resize',close,{signal});
  window.addEventListener('blur',close,{signal});
  window.addEventListener('wheel',close,{signal});
  signal?.addEventListener('abort', () => {
    host.remove();
    queueMicrotask(() => root.unmount());
  }, {once:true});

  function open(target: {x:number; y:number; scale:number}, {quiet,toggle,resume,cancel,frame,avoid=[],subject}: Options) {
    if (!panel) {
      document.body.append(host);
      flushSync(() => root.render(createElement(ActionArc,{ren:true})));
      panel = host.querySelector<HTMLElement>('.ren-menu')!;
    }
    const part = (name:string) => host.querySelector<HTMLElement>('.arc-'+name)!;
    part('title').textContent = subject?.title ?? 'Рэн';
    part('hint').textContent = subject?.hint ?? [quiet ? 'Тихий шаг' : 'Обычный шаг', resume && 'Путь сохранён'].filter(Boolean).join(' · ');
    part('walk-label').textContent = subject?.walkLabel ?? 'Продолжить';
    part('walk').hidden = !resume;
    part('walk').onclick = () => { close(); resume?.(); };
    part('label').textContent = subject?.action ?? (quiet ? 'Встать' : 'Присесть');
    const icon=panel.querySelector<SVGSVGElement>('.stance')!;
    icon.style.display=subject?.icon ? 'none' : '';
    panel.querySelector('.object-icon')?.remove();
    if (subject?.icon) {
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 32 32');
      svg.setAttribute('class','object-icon');
      svg.setAttribute('aria-hidden','true');
      const path=document.createElementNS(svg.namespaceURI,'path');
      path.setAttribute('d',subject.icon);
      svg.append(path);
      icon.after(svg);
    }
    part('use').onclick = () => { close(); toggle(); };
    part('cancel').hidden = !cancel;
    part('cancel').onclick = () => { close(); cancel?.(); };
    panel.classList.toggle('triple', !!cancel);
    part('dismiss').onclick = close;
    panel.classList.toggle('quiet',quiet);
    const radius = subject ? 22 : Math.min(90,(quiet ? 105 : 140)*target.scale);
    // Leave room for the longer left label in the three-action layout.
    const inset = cancel ? 12 : 0;
    const bounds = inset ? { ...frame, x: frame.x + inset, width: frame.width - 2 * inset } : frame;
    const layout = arcLayout(target,bounds,!!resume,false,radius);
    // Keep the doorway controls reachable when the opposite side has space.
    const otherY = layout.below ? target.y-radius-174 : target.y+radius+14;
    const rects = avoid.map(el => el.getBoundingClientRect());
    const overlaps = (y:number) => rects.some(r => r.left<layout.x+115 && r.right>layout.x-115 &&
      r.top<y+160 && r.bottom>y);
    if (otherY>=frame.y && otherY+160<=frame.y+frame.height && overlaps(layout.y) && !overlaps(otherY)) {
      layout.y = otherY;
      layout.below = !layout.below;
    }
    positionArc(panel,layout,target,!!resume,true,!subject,target.scale,quiet ? 'quiet' : 'standing');
    active = layout;
    panel.hidden = false;
  }
  return {open,close,get layout() { return active; }};
}
