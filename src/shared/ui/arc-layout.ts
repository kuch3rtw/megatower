type Point = { x:number; y:number };
type Frame = Point & { width:number; height:number };
const clamp = (x:number, min:number, max:number) => Math.max(min, Math.min(max,x));

// A card occupies 64 px. The two controls add another 96 px on the side facing the target.
export function arcLayout(p: Point, frame: Frame, walk: boolean, scout = false, radius = 20) {
  const half = walk ? 126 : 120;
  const x = clamp(p.x, frame.x + half, frame.x + frame.width - half);
  const height = scout ? 64 : 160;
  const top = frame.y + 4, bottom = frame.y + frame.height - 4;
  const above = p.y - top;
  const clearance = walk && Math.abs(x - p.x) < 14 ? 150 : height + 15;
  const below = above < clearance && bottom - p.y > above;
  const gap = Math.max(scout ? 58 : 32, radius + 14);
  const y = clamp(p.y + (below ? gap : -height - gap), top, bottom - height);
  return { x, y, below };
}

export function positionArc(arc: HTMLElement, layout: ReturnType<typeof arcLayout>, target: Point,
  walk: boolean, use: boolean, person: boolean, scale: number, pose?: 'standing' | 'quiet') {
  const scout = !walk && !use;
  const { x, y, below } = layout;
  arc.style.translate = Math.round(x) + 'px ' + Math.round(y) + 'px';
  arc.classList.toggle('below', below);
  arc.classList.toggle('single', walk !== use);
  arc.classList.toggle('scout', scout);
  arc.classList.toggle('person', person);
  const w = clamp(156 * scale, 32, 90);
  const h = clamp((pose === 'quiet' ? 210 : pose ? 280 : 258) * scale, 32, pose ? 180 : 110);
  const pin = {x:target.x-x, y:target.y-y};
  const start = scout ? below ? 0 : 64 : below ? 96 : 64;
  const dy = pin.y - start;
  const length = Math.hypot(pin.x, dy);
  const inset = person && length ? 4 + length / Math.max(2 * Math.abs(pin.x) / w, 2 * Math.abs(dy) / h) : 0;
  const vars = { 'pin-x': pin.x, 'pin-y': pin.y, 'target-w': w, 'target-h': h,
    'lead-y': start, 'lead-l': Math.max(0, length - inset) };
  for (const [key, value] of Object.entries(vars)) arc.style.setProperty('--' + key, value + 'px');
  arc.style.setProperty('--angle', Math.atan2(dy, pin.x) + 'rad');
}
