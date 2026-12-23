import { expect, it } from 'vitest';
import { Game, dist, duct, fixed, pt, relay, relayDepth, ductPosition, ventilation } from '../../../src/pages/shift/game';
import { missionMap } from '../../../src/pages/shift/missionMap';
import { RoomCamera } from '../../../src/pages/shift/camera';
import { ventBounds, ventHit } from '../../../src/pages/shift/ventilation';
import { centerU, centerV, project } from '../../../src/pages/shift/projection';


it('descends, cuts K-17 from beside the panel, and climbs the same ladder with the power still cut', () => {
  const g = new Game();
  g.startDescentPractice();
  const settle = () => {
    for (let i=0; i<900; i++) {
      g.tick(1/60);
      if (!g.transit && !g.route.length && !g.relayOrder && !g.cutting && !g.queued) return;
    }
    throw new Error('ventilation action did not finish');
  };
  expect(g.near('service')).toBe(true);
  g.interact('service');
  settle();
  expect(g.inRelay).toBe(true);
  expect(g.pos).toEqual(duct.landing);
  expect(g.ladderHeight).toBeCloseTo(-relayDepth);
  expect(g.go(pt(3,5))).toBe(false);
  expect(missionMap(g,'vent')).toContain('Лестница 10');
  g.operateRelay('wires');
  expect(g.route).toContainEqual(pt(2,3));
  settle();
  expect(g.pos).toEqual(relay.wires);
  expect(g.circuit).toBe('off');
  g.operateRelay('exit');
  settle();
  expect(g.warehouseControls).toBe(true);
  expect(g.ladderHeight).toBeCloseTo(0);
  expect(g.pos).toEqual(fixed.service);
  expect(g.sensorsArmed).toBe(false);
  expect(g.canService).toBe(true);
  const normal = new Game();
  normal.startVentPractice();
  expect(normal.ductEnabled).toBe(true);
  expect(missionMap(normal, 'vent')).toContain('Лестница 10');
});

it.each([[390,760],[1390,760]])('distinguishes every floor tile, the ladder and the cabinet at %ipx', (w,h) => {
  const camera = new RoomCamera(ventBounds);
  camera.fit(w,h,{x:0,y:100,width:w,height:h-200});
  const g = new Game();
  g.startDescentPractice();
  g.inRelay = true;
  const hit = (p: typeof g.pos,z=0) => {
    const {u,v} = project({...p,z:z-relayDepth});
    return ventHit(camera,g,pt(w/2+camera.x+(u-centerU)*camera.s,h/2+camera.y+(v-centerV)*camera.s));
  };
  for (const zoom of [1,1.55,2.4]) {
    camera.scale(zoom);
    camera.pan(-36,70);
    for(const tile of ventilation.tiles) expect(hit(ductPosition(tile))).toEqual(tile);
    expect(hit(pt(1.59,7),.89)).toBe('exit');
    expect(hit(pt(4.57,2.52),.95)).toBe('wires');
    expect(hit(pt(4.57,2.42),1.49)).toBe('wires');
  }
});

it('starts at 09 with the entire B1 connected and reversible through both curves', () => {
  const g = new Game();
  g.startDescentPractice();
  g.interact('service');
  for (let i=0; i<300; i++) g.tick(1/60);
  expect(g.inRelay).toBe(true);
  expect(g.pos).toEqual(duct.landing);
  expect(g.ductEnabled).toBe(true);
  const route = ventilation.route(g.pos,relay.duct)!;
  expect(route).toContainEqual(relay.wires);
  for (const [i,p] of route.entries()) {
    const from = route[i-1] ?? g.pos;
    const midpoint = pt((from.x+p.x)/2,(from.y+p.y)/2);
    expect(dist(ductPosition(from),ductPosition(midpoint))).toBeLessThan(.56);
    expect(dist(ductPosition(p),ductPosition(midpoint))).toBeLessThan(.56);
  }
  expect(ventilation.route(relay.duct, g.pos)).toEqual([g.pos,...route.slice(0,-1)].reverse());
});

it('faces the rendered step on both bends towards 10 and on the way back to 09', () => {
  const g = new Game();
  g.startVentPractice();
  for (const end of [relay.duct, relay.exit]) {
    expect(g.go(end)).toBe(true);
    for (let i=0; i<900 && g.route.length; i++) {
      const a = ductPosition(g.pos);
      g.tick(1/60);
      const b = ductPosition(g.pos);
      const forward = Math.sin(g.facing)*(b.x-a.x) + Math.cos(g.facing)*(b.y-a.y);
      if (forward < dist(a,b) * .999) throw Error('Facing away at ' + JSON.stringify(g.pos));
    }
    expect(g.pos).toEqual(end);
  }
});
