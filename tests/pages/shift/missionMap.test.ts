import {
  fixtures, hitPanel, nearby, Game, duct, pace, pt, receivingDoor, relay, spareCard,
} from '../../../src/entities/shift';
import { expect, it } from 'vitest';
import { missionMap, planPoint } from './render-map';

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
  g.bay.collectSpare();
  g.advanceFrame(.15);
  g.player.stop();
  expect(g.bay.cabinetOpen).toBe(0);
  g.player.pos = spareCard;
  g.bay.collectSpare();
  g.advanceFrame(.25 * pace);
  expect(g.bay.cabinetOpen).toBeGreaterThan(0);
  expect(g.bay.cabinetOpen).toBeLessThan(1);
  g.player.stop();
  g.advanceFrame(.8 * pace);
  expect(g.bay.cabinetOpen).toBe(1);
  expect(g.vault.hasCard).toBe(false);
  g.bay.collectSpare();
  g.advanceFrame(.02);
  expect(g.vault.hasCard).toBe(true);
  expect(missionMap(g,'bay')).toContain('Пусто');
  expect(new Game().bay.cabinetOpen).toBe(0);
});

it('keeps the left-hand grate hidden on the map and in touch controls until discovered', () => {
  const g = new Game();
  g.startBayPractice();
  g.player.pos = duct.bay;
  const screen = (p: typeof spareCard) => pt(p.x * 80, p.y * 80);
  const tap = () => hitPanel(g, screen(duct.bay), screen, .25);
  expect(missionMap(g, 'bay')).not.toContain('Сервисный лаз');
  expect(tap()).toBeUndefined();
  expect(nearby(g)).not.toBe(fixtures.duct);
  g.ventilation.operate('duct');
  expect(g.ventilation.order).toBeUndefined();
  g.tick(1 / 60);
  expect(g.ventilation.ductKnown).toBe(true);
  expect(missionMap(g, 'bay')).toContain('Сервисный лаз');
  expect(tap()).toBe(fixtures.duct);
  expect(nearby(g)).toBe(fixtures.duct);
  g.watch!.visible = true;
  fixtures.duct.activate(g);
  g.tick(1 / 60);
  expect(g.passages.transit).toBeUndefined();
  expect(g.door10.inside).toBe(true);
  expect(new Game().ventilation.ductKnown).toBe(false);
});

it('starts a B1 test at the open warehouse hatch with both exits and no passes', () => {
  const g = new Game();
  const preview = missionMap(g, 'vent');
  expect(preview).toContain('Лестница 09');
  expect(preview).toContain('Лестница 10');
  expect(preview).not.toContain('class="runner"');
  expect(g.ventilation.ductKnown).toBe(false);
  g.startVentPractice();
  expect(g.started && g.ventilation.inside && g.ventilation.ductKnown).toBe(true);
  expect(g.player.pos).toEqual(relay.exit);
  expect(g.hatch.hatchOpen).toBe(true);
  expect(g.door10.hasTen || g.vault.hasCard).toBe(false);
  expect(g.security.circuit).toBe('armed');
  const map = missionMap(g,'vent');
  expect(map.match(/<button[^>]* data-stop=/g)).toHaveLength(6);
  expect(map).toContain('class="runner"');
  expect(map).not.toContain('class="enemy"');
  expect(missionMap(g,'hall')).not.toContain('class="runner"');
  g.ventilation.operate('exit');
  for (let i=0; i<160; i++) g.tick(1/60);
  expect(g.ventilation.inside || g.door10.inside || g.ventilation.changingFloor).toBe(false);
  expect(g.player.pos).toEqual(relay.exit);
  expect(missionMap(g,'vent')).not.toContain('class="runner"');
});
