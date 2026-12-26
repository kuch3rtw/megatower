import { expect, it } from 'vitest';
import { Game, dist, duct, fixed, pt, relay, relayDepth, ductPosition, ventilation } from '../../../src/entities/shift';
import { missionMap } from './render-map';
import { RoomCamera } from '../../../src/pages/shift/camera';
import { ventBounds, ventHit } from '../../../src/pages/shift/ventilation';
import { centerU, centerV, project } from '../../../src/pages/shift/projection';


it('descends, cuts K-17 from beside the panel, and climbs the same ladder with the power still cut', () => {
  const g = new Game();
  g.startDescentPractice();
  const settle = () => {
    for (let i=0; i<900; i++) {
      g.tick(1/60);
      if (!g.passages.transit && !g.player.route.length && !g.ventilation.order && !g.devices.cutting && !g.player.queued) return;
    }
    throw new Error('ventilation action did not finish');
  };
  expect(g.targets.near('service')).toBe(true);
  g.actions.interact('service');
  settle();
  expect(g.ventilation.inside).toBe(true);
  expect(g.player.pos).toEqual(duct.landing);
  expect(g.ventilation.ladderHeight).toBeCloseTo(-relayDepth);
  expect(g.player.go(pt(3,5))).toBe(false);
  expect(missionMap(g,'vent')).toContain('Лестница 10');
  g.ventilation.operate('wires');
  expect(g.player.route).toContainEqual(pt(2,3));
  settle();
  expect(g.player.pos).toEqual(relay.wires);
  expect(g.security.circuit).toBe('off');
  g.ventilation.operate('exit');
  settle();
  expect(g.zone.warehouse).toBe(true);
  expect(g.ventilation.ladderHeight).toBeCloseTo(0);
  expect(g.player.pos).toEqual(fixed.service);
  expect(g.security.sensorsArmed).toBe(false);
  expect(g.props.canService).toBe(true);
  const normal = new Game();
  normal.startVentPractice();
  expect(normal.ventilation.ductEnabled).toBe(true);
  expect(missionMap(normal, 'vent')).toContain('Лестница 10');
});

it.each([[390,760],[1390,760]])('distinguishes every floor tile, the ladder and the cabinet at %ipx', (w,h) => {
  const camera = new RoomCamera(ventBounds);
  camera.fit(w,h,{x:0,y:100,width:w,height:h-200});
  const g = new Game();
  g.startDescentPractice();
  g.ventilation.inside = true;
  const hit = (p: typeof g.player.pos,z=0) => {
    const {u,v} = project({...p,z:z-relayDepth});
    return ventHit(camera,g,pt(w/2+camera.x+(u-centerU)*camera.s,h/2+camera.y+(v-centerV)*camera.s));
  };
  for (const zoom of [1,1.55,2.4]) {
    camera.scale(zoom);
    camera.pan(-36,70);
    for(const tile of ventilation.tiles) expect(hit(ductPosition(tile))).toEqual(tile);
    expect(hit(pt(1.59,8),.89)).toBe('exit');
    expect(hit(pt(4.57,2.52),.95)).toBe('wires');
    expect(hit(pt(4.57,2.42),1.49)).toBe('wires');
  }
});

it('starts at 09 with the entire B1 connected and reversible through both curves', () => {
  const g = new Game();
  g.startDescentPractice();
  g.actions.interact('service');
  for (let i=0; i<300; i++) g.tick(1/60);
  expect(g.ventilation.inside).toBe(true);
  expect(g.player.pos).toEqual(duct.landing);
  expect(g.ventilation.ductEnabled).toBe(true);
  const route = ventilation.route(g.player.pos,relay.duct)!;
  expect(route).toContainEqual(relay.wires);
  for (const [i,p] of route.entries()) {
    const from = route[i-1] ?? g.player.pos;
    const midpoint = pt((from.x+p.x)/2,(from.y+p.y)/2);
    expect(dist(ductPosition(from),ductPosition(midpoint))).toBeLessThan(.56);
    expect(dist(ductPosition(p),ductPosition(midpoint))).toBeLessThan(.56);
  }
  expect(ventilation.route(relay.duct, g.player.pos)).toEqual([g.player.pos,...route.slice(0,-1)].reverse());
});

it('faces the rendered step on both bends towards 10 and on the way back to 09', () => {
  const g = new Game();
  g.startVentPractice();
  for (const end of [relay.duct, relay.exit]) {
    expect(g.player.go(end)).toBe(true);
    for (let i=0; i<900 && g.player.route.length; i++) {
      const a = ductPosition(g.player.pos);
      g.tick(1/60);
      const b = ductPosition(g.player.pos);
      const forward = Math.sin(g.player.facing)*(b.x-a.x) + Math.cos(g.player.facing)*(b.y-a.y);
      if (forward < dist(a,b) * .999) throw Error('Facing away at ' + JSON.stringify(g.player.pos));
    }
    expect(g.player.pos).toEqual(end);
  }
});
