import { bay, dist, pace, pt, same, talkDuration, type Game, type Guard, type Interception, type Point } from '../../../entities/shift';

type Id = Interception['id'];
const npc = (g: Game, id: Id) => id === 'watch' ? g.watch! : g.patrolGuard;

export function stopWindow(g: Game, guard: Guard) {
  if (g.watch?.talking) return { left: Math.max(0, talkDuration - g.time), total: talkDuration };
  return { left: guard.wait, total: Math.max(guard.stop.wait, guard.wait) };
}

export function approachTime(g: Game, steps: readonly Point[]) {
  let p = g.player.pos, time = 0;
  for (const q of steps) {
    time += dist(p, q) / g.player.quietSpeed + 1 / 60;
    p = q;
  }
  return time;
}

export function nearbyFloor(g: Game, guard: Guard) {
  const cells: Point[] = [];
  for (let x = Math.ceil(guard.pos.x - 1.45); x <= guard.pos.x + 1.45; x++) {
    for (let y = Math.ceil(guard.pos.y - 1.45); y <= guard.pos.y + 1.45; y++) {
      const q = pt(x, y), d = dist(q, guard.pos);
      if (d >= .57 && d <= 1.45 && (guard.inside ? bay.open(q) : g.routes.clear(q))) cells.push(q);
    }
  }
  return cells;
}

// A forecast never executes live orders. Sample the intended quiet route on a
// second copy to prefer a waiting cell the target won't walk through or see.
function exposure(g: Game, steps: readonly Point[], depart: number, until: number) {
  const sim = g.forkForForecast();
  if (!sim.player.quiet) sim.player.toggleQuiet();
  let started = false;
  const danger: Point[] = [];
  while (sim.time < until && !sim.locked) {
    if (!started && sim.time >= depart) {
      sim.player.route = [...steps];
      started = true;
    }
    const cell = sim.player.route[0] ?? sim.player.pos;
    sim.tick(1 / 30);
    if (sim.guards.some(n => n.inside === sim.door10.inside && n.drawsSector(sim) &&
        (dist(sim.player.pos, n.pos) < .57 || n.sees(sim, sim.player.pos))) &&
        !danger.some(q => same(q, cell))) danger.push(cell);
  }
  return danger;
}

function predict(g: Game, id: Id, paused: boolean) {
  const sim = g.forkForForecast(), guard = npc(sim, id);
  const path = [{ p: guard.pos, time: g.time }];
  const current = guard.pos;
  let best: { plan: Interception; danger: Point[] } | undefined;
  let lastStop = guard.wait ? guard.stop : undefined;
  // Look only within this room. Never reveal a second patrol circuit.
  for (let i = 1; i <= 240; i++) {
    sim.tick(.05);
    if (sim.locked || guard.crossing || guard.inside !== g.door10.inside || guard.pursuit ||
        guard.heardAt !== npc(g, id).heardAt || (id === 'patrol' && sim.patrol.mode !== 'patrol')) break;
    if (i % 2 === 0) path.push({ p: guard.pos, time: sim.time });
    if (sim.watch?.talking || !guard.wait || guard.stop === lastStop || same(guard.pos, current) ||
        guard.stop.enter || !same(guard.pos, guard.stop.p) || guard.scanning || Math.cos(guard.heading - guard.stop.face) < .99 ||
        (id === 'patrol' && sim.reader.atReader && (sim.reader.cardCheck ||
          (!sim.vault.open && !sim.vault.doorVisit && sim.security.caseProtected)))) continue;
    lastStop = guard.stop;
    const end = sim.time + guard.wait;
    const candidates = nearbyFloor(sim, guard).filter(cell => guard.canReachPass(sim, cell))
      .map(cell => ({ cell, steps: g.player.planWalk(cell, paused) }))
      .sort((a,b) => (a.steps?.length ?? Infinity) - (b.steps?.length ?? Infinity));
    for (const { cell, steps } of candidates) {
      if (!steps) continue;
      const arrival = g.time + approachTime(g, steps);
      if (arrival + .18 > end) continue;
      const slack = steps.length && !g.player.route.length ? end - arrival - .32 : 0;
      // Try a few bounded departures. Never change the chosen route mid-order.
      for (const delay of slack > .3 ? [0, slack / 3, 2 * slack / 3, slack] : [0]) {
        const depart = g.time + delay;
        const danger = exposure(g, steps, depart, Math.max(arrival + delay, sim.time));
        const plan: Interception = { id, cell, stop: guard.stop, inside: guard.inside, heardAt: guard.heardAt,
          path: [...path, { p: guard.pos, time: sim.time }], depart, ready: sim.time, end };
        if (!danger.length) return { plan, danger };
        if (!best || danger.length < best.danger.length) best = { plan, danger };
      }
    }
    if (best) break;
  }
  return best;
}

const cache = new WeakMap<Game, { at: number; key: string; value: ReturnType<typeof predict> }>();
export function nextMeeting(g: Game, id: Id, paused: boolean) {
  const guard = npc(g, id);
  if (g.locked || !g.started || g.watch?.pursuit || g.patrolGuard.pursuit || g.lift.moving || guard.crossing || guard.sound ||
      (id === 'patrol' && g.patrol.mode !== 'patrol')) return;
  const key = [id, guard.step, guard.inside, guard.wait > 0, guard.heardAt, g.watch?.talking,
    g.patrol.mode, g.vault.open, g.props.cart.x, g.props.barrel.x, g.props.power, g.props.radioAt,
    g.bay.steamLeft > 0, paused, g.player.pos.x.toFixed(0), g.player.pos.y.toFixed(0), g.player.route.length].join('/');
  let hit = cache.get(g);
  if (!hit || hit.key !== key || g.time - hit.at >= .2 * pace) {
    hit = { at: g.time, key, value: predict(g, id, paused) };
    cache.set(g, hit);
  }
  return hit.value;
}
