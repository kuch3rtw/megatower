import { expect, it } from 'vitest';
import { Game, pt, items } from '../../../src/entities/shift';
import { PropMotion } from '../../../src/pages/shift/props';

it('waits for exploration, then shows one local affordance and leaves gameplay untouched', () => {
  const g = new Game(),
    props = new PropMotion();
  g.started = true;
  props.update(g);
  g.time = 1;
  props.update(g);
  expect(items.some((id) => props.cue(id))).toBe(false);
  g.player.pos = pt(1, 4);
  g.player.trail.push(g.player.pos);
  props.update(g);
  g.time += 0.6;
  const before = JSON.stringify(g);
  props.update(g);
  expect(items.filter((id) => props.cue(id))).toEqual(['locker']);
  expect(props.angle).toBeGreaterThan(0.2);
  expect(JSON.stringify(g)).toBe(before);
  expect(g.events.audio).toEqual([]);
  const angle = props.angle;
  g.patrolGuard.visible = true;
  props.update(g);
  expect(props.angle).toBe(angle);
  g.time += 0.25;
  props.update(g);
  expect(props.angle).toBe(0);
});
it('keeps animated parts still while paused and lets the fans coast when power fails', () => {
  const g = new Game(),
    props = new PropMotion();
  g.started = true;
  props.update(g, 'light');
  g.time = 0.36;
  props.update(g, 'light');
  const { rattle, rotor } = props;
  expect(rattle).toBeGreaterThan(0);
  for (let i = 0; i < 30; i++) props.update(g, 'light');
  expect(props.rattle).toBe(rattle);
  expect(props.rotor).toBe(rotor);
  g.props.power = false;
  g.time += 0.5;
  props.update(g);
  expect(props.rotor - rotor).toBeGreaterThan(0);
  expect(props.rotor - rotor).toBeLessThan(0.5);
  g.time += 6;
  props.update(g);
  const stopped = props.rotor;
  g.time++;
  props.update(g);
  expect(props.rotor).toBeCloseTo(stopped, 3);
  g.props.power = true;
  g.time++;
  props.update(g);
  expect(props.rotor - stopped).toBeGreaterThan(0.5);
});
it('follows a real locker interaction through the preview without snapping shut', () => {
  const g = new Game(),
    props = new PropMotion();
  g.started = true;
  g.player.pos = pt(1, 4);
  g.player.trail.push(g.player.pos);
  props.update(g);
  g.time = 0.55;
  props.update(g);
  const ajar = props.angle;
  expect(ajar).toBeGreaterThan(0);
  expect(g.actions.use('locker')).toBe(true);
  props.update(g);
  expect(props.angle).toBe(ajar);
  g.time += 0.2;
  props.update(g);
  expect(props.angle).toBeGreaterThan(1.3);
  g.time += 1;
  props.update(g);
  expect(props.angle).toBe(0);
  expect(g.player.hidden).toBe(true);
});
it('previews each selected prop without moving the cart, unlocking the door or switching power', () => {
  const g = new Game(),
    props = new PropMotion();
  g.started = true;
  for (const id of items) {
    props.update(g, id);
    g.time += 0.6;
    props.update(g, id);
    expect(props.cue(id)).toBe(1);
  }
  expect(g.props.cart).toEqual(pt(5, 5));
  expect(g.vault.open).toBe(false);
  expect(g.props.power).toBe(true);
  expect(g.events.used.size).toBe(0);
});

it('runs the screen pulses before boarding, then follows the ride and pauses with the game', () => {
  const g = new Game(), props = new PropMotion();
  props.update(g, undefined, undefined, 2300);
  expect(props.displayTime).toBeCloseTo(2.3);
  g.lift.board();
  props.update(g);
  expect(props.displayTime).toBe(0);
  g.advanceFrame(.3);
  props.update(g);
  const midRide = props.displayTime;
  expect(midRide).toBeGreaterThan(0);
  props.update(g, undefined, undefined, 6700);
  expect(props.displayTime).toBe(midRide);
  g.advanceFrame(2);
  props.update(g);
  expect(props.displayTime).toBeGreaterThan(midRide);
});
