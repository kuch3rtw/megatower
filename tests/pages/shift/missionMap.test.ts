import { expect, it } from 'vitest';
import { fixtures, hitPanel, nearby } from '../../../src/pages/shift/interactions';
import { Game, duct, pace, pt, receivingDoor, relay, spareCard } from '../../../src/pages/shift/game';
import { missionMap, planPoint } from '../../../src/pages/shift/missionMap';

it('aligns the landing on each side of the door with the same threshold', () => {
  const door = planPoint(pt(6,0),'hall');
  const hall = planPoint(receivingDoor.hall,'hall');
  const bay = planPoint(receivingDoor.room,'bay');
  expect(hall.y).toBe(bay.y);
  expect(hall.x).toBeLessThan(door.x);
  expect(bay.x - door.x).toBe(door.x - hall.x);
  expect(planPoint(pt(3.5,-3.5),'hall')).toEqual(planPoint(pt(-.5,3.5),'bay'));
  const g = new Game();
  for (const room of ['hall','bay'] as const) {
    const plan = missionMap(g, room);
    expect(plan).toContain('data-room="hall"');
    expect(plan).toContain('data-room="bay"');
    expect(plan).toContain(room === 'hall' ? 'Хранилище' : 'Короб №09');
  }
});

it('opens the cabinet on arrival and keeps the pass inside when interrupted', () => {
  const g = new Game();
  g.startBayPractice();
  g.collectSpare();
  g.advanceFrame(.15);
  g.stop();
  expect(g.cabinetOpen).toBe(0);
  g.pos = spareCard;
  g.collectSpare();
  g.advanceFrame(.25 * pace);
  expect(g.cabinetOpen).toBeGreaterThan(0);
  expect(g.cabinetOpen).toBeLessThan(1);
  g.stop();
  g.advanceFrame(.8 * pace);
  expect(g.cabinetOpen).toBe(1);
  expect(g.hasCard).toBe(false);
  g.collectSpare();
  g.advanceFrame(.02);
  expect(g.hasCard).toBe(true);
  expect(missionMap(g,'bay')).toContain('Пусто');
  expect(new Game().cabinetOpen).toBe(0);
});

it('keeps the left-hand grate hidden on the map and in touch controls until discovered', () => {
  const g = new Game();
  g.startBayPractice();
  g.pos = duct.bay;
  const screen = (p: typeof spareCard) => pt(p.x * 80, p.y * 80);
  const tap = () => hitPanel(g, screen(duct.bay), screen, .25);
  expect(missionMap(g, 'bay')).not.toContain('Сервисный лаз');
  expect(tap()).toBeUndefined();
  expect(nearby(g)).not.toBe(fixtures.duct);
  g.operateRelay('duct');
  expect(g.relayOrder).toBeUndefined();
  g.tick(1 / 60);
  expect(g.ductKnown).toBe(true);
  expect(missionMap(g, 'bay')).toContain('Сервисный лаз');
  expect(tap()).toBe(fixtures.duct);
  expect(nearby(g)).toBe(fixtures.duct);
  g.watch!.visible = true;
  fixtures.duct.activate(g);
  g.tick(1 / 60);
  expect(g.transit).toBeUndefined();
  expect(g.inReceiving).toBe(true);
  expect(new Game().ductKnown).toBe(false);
});

it('starts a B1 test at the open warehouse hatch with both exits and no passes', () => {
  const g = new Game();
  const preview = missionMap(g, 'vent');
  expect(preview).toContain('Лестница 09');
  expect(preview).toContain('Лестница 10');
  expect(preview).not.toContain('class="runner"');
  expect(g.ductKnown).toBe(false);
  g.startVentPractice();
  expect(g.started && g.inRelay && g.ductKnown).toBe(true);
  expect(g.pos).toEqual(relay.exit);
  expect(g.hatchOpen).toBe(true);
  expect(g.hasTen || g.hasCard).toBe(false);
  expect(g.circuit).toBe('armed');
  const map = missionMap(g,'vent');
  expect(map.match(/<button data-stop=/g)).toHaveLength(6);
  expect(map).toContain('class="runner"');
  expect(map).not.toContain('class="enemy"');
  expect(missionMap(g,'hall')).not.toContain('class="runner"');
  g.operateRelay('exit');
  for (let i=0; i<160; i++) g.tick(1/60);
  expect(g.inRelay || g.inReceiving || g.changingFloor).toBe(false);
  expect(g.pos).toEqual(relay.exit);
  expect(missionMap(g,'vent')).not.toContain('class="runner"');
});
