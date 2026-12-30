type Point = { x: number; y: number };

import { walkHoldMs } from './room-gesture';
export { walkHoldMs, tapSlop } from './room-gesture';

// Use client coordinates in both the full-screen mission and the inset hub.
function holdRing(event: PointerEvent) {
  const doc = (event.currentTarget as HTMLElement | null)?.ownerDocument;
  if (!doc?.body) return;
  const ring = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.setAttribute('aria-hidden','true');
  ring.setAttribute('class','walk-hold');
  ring.setAttribute('viewBox','0 0 28 28');
  const x = Math.max(15,Math.min(doc.documentElement.clientWidth-15,event.clientX));
  const y = event.clientY + (event.clientY < 58 ? 42 : -42);
  ring.style.cssText = `position:fixed;z-index:20;pointer-events:none;width:28px;height:28px;left:${x-14}px;top:${y-14}px`;
  const circle = doc.createElementNS(ring.namespaceURI,'circle');
  circle.setAttribute('cx','14');
  circle.setAttribute('cy','14');
  circle.setAttribute('r','11');
  circle.setAttribute('fill','#061723e6');
  circle.setAttribute('stroke','#345164');
  circle.setAttribute('stroke-width','3');
  ring.append(circle);
  const arc = circle.cloneNode() as SVGCircleElement;
  arc.setAttribute('fill','none');
  arc.setAttribute('stroke','#80ffe1');
  arc.setAttribute('transform','rotate(-90 14 14)');
  arc.setAttribute('pathLength','100');
  arc.setAttribute('stroke-dasharray','100');
  ring.append(arc);
  doc.body.append(ring);
  ring.animate([{opacity:0},{opacity:0,offset:.16},{opacity:1,offset:.25},{opacity:1}],walkHoldMs);
  arc.animate([{strokeDashoffset:'100'},{strokeDashoffset:'0'}],walkHoldMs);
  return ring;
}

export function walkHoldLabel(reachable: boolean) {
  return reachable ? 'Пауза · Отпусти, чтобы идти' : 'Пауза · Нет прохода';
}

// Each scene projects pointer coordinates onto its own floor. Only the
// gesture owns the temporary pause, independent of the player's pause menu.
export function createWalkHold(preview: (p: Point) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let point: Point | undefined;
  let ring: SVGSVGElement | undefined;
  function clear() {
    ring?.remove();
    ring = undefined;
    clearTimeout(timer);
    timer = undefined;
    point = undefined;
  }
  function start(p: Point, allowed: () => boolean, event: PointerEvent) {
    clear();
    point = p;
    ring = holdRing(event);
    timer = setTimeout(() => {
      ring?.remove();
      timer = undefined;
      if (point && allowed()) preview(point);
      else clear();
    }, walkHoldMs);
  }
  function track(p: Point) {
    if (!point) return false;
    point = p;
    if (timer !== undefined) return false;
    preview(p);
    return true;
  }
  function steer(p: Point) {
    if (!point || timer === undefined) return;
    ring?.remove();
    clearTimeout(timer);
    timer = undefined;
    point = p;
  }
  return { start, track, steer, clear, get point() { return timer === undefined ? point : undefined; } };
}

export function bindHoldCancel(surface: HTMLElement, cancel: () => void, signal: AbortSignal) {
  const win = surface.ownerDocument?.defaultView;
  win?.addEventListener('blur', cancel, { signal });
  win?.addEventListener('keydown', e => { if (e.key === 'Escape') cancel(); }, { signal });
  surface.addEventListener('contextmenu', e => e.preventDefault(), { signal });
  signal.addEventListener('abort', cancel, { once: true });
}

// Only the side of entry matters. Replan from Ren with the destination
// blocked until the last step, so an approach never crosses its own goal.
export function approachWalk(previous: Point[] | undefined, target: Point, direct: Point[],
  plan: (via: Point, avoid: Point) => Point[] | undefined,
  canEnter: (via: Point, target: Point) => boolean, locked = 0) {
  const last = previous?.at(-1);
  if (!previous || !last || direct.length <= locked) return direct;
  const dx = last.x - target.x, dy = last.y - target.y;
  // Pointerup and sub-cell motion must keep the previewed side.
  if (!dx && !dy) return previous;
  if (Math.abs(dx) === Math.abs(dy)) return direct;
  const via = Math.abs(dx) > Math.abs(dy)
    ? { x: target.x + Math.sign(dx), y: target.y }
    : { x: target.x, y: target.y + Math.sign(dy) };
  const entry = direct.at(-2);
  if (entry?.x === via.x && entry.y === via.y) return direct;
  if (!canEnter(via, target)) return direct;
  const steps = plan(via, target);
  return steps ? [...steps, target] : direct;
}
