import { expect, it } from 'vitest';
import { Game, items, pt, relay, type RelayAction } from '../../../src/entities/shift';
import { arcLayout, guardHint } from '../../../src/pages/shift/runtime/arc-display';
import { consequence } from '../../../src/pages/shift/runtime/consequence';
import { guardPlan } from '../../../src/pages/shift/runtime/guard';
import { inspectItem } from '../../../src/pages/shift/ui/context/items';

for (const [width, height] of [[320, 568], [390, 844]]) {
  it('keeps the card and both actions inside the phone at ' + width, () => {
    const frame = { x: 0, y: 125, width, height: height - 200 };
    for (const scout of [false, true]) for (const walk of [false, true]) {
      for (const x of [0, width / 2, width]) for (const y of [130, 215, 308, height - 80]) {
        const a = arcLayout(pt(x, y), frame, walk, scout);
        expect(a.x).toBeGreaterThanOrEqual(115);
        expect(a.x).toBeLessThanOrEqual(width - 115);
        expect(a.y).toBeGreaterThanOrEqual(frame.y);
        expect(a.y + (scout ? 64 : 160)).toBeLessThanOrEqual(frame.y + frame.height);
        expect(a.below ? a.y : a.y + (scout ? 64 : 160)).toSatisfy((edge: number) => a.below ? edge > y : edge < y);
      }
    }
  });
}

it('provides local hints for every fixture and for all six ventilation controls', () => {
  const g = new Game();
  const at = { cell: pt(1, 1), position: pt(1, 1), offset: pt(0, 0) };
  for (const item of items) expect(inspectItem(item)).toBeTruthy();
  g.start();
  expect(consequence(g, { ...at, room: 'hall', id: 'lift' }, false)).toBeUndefined();
  g.cargo.parcel = { kind: 'ren' };
  expect(consequence(g, { ...at, room: 'hall', id: 'lift' }, false)?.detail).toContain('кейс');
  g.cargo.parcel = { kind: 'home' };
  for (const id of [...items, '10' as const]) if (id !== 'lift')
    expect(consequence(g, { ...at, room: 'hall', id }, false)?.detail, id).toBeTruthy();
  g.startBayPractice();
  for (const id of ['10', 'rail', 'purge', 'relay', 'cache', 'belt', 'cabinet', 'duct'] as const)
    expect(consequence(g, { ...at, room: 'bay', id }, false)?.detail, id).toBeTruthy();
  for (const id of Object.keys(relay) as RelayAction[])
    expect(consequence(g, { ...at, room: 'vent', id }, false)?.detail, id).toBeTruthy();
  expect(g.player.route).toEqual([]);
});

it('shows the current approach and replaces it with the chase restriction', () => {
  const g = new Game();
  g.start();
  const hint = () => guardHint(g, guardPlan(g, 'patrol', g.patrolGuard.pos, false));
  expect(hint()).toMatch(/Тихий подход|Путь на виду/);
  g.patrolGuard.pursuit = { last: g.player.pos, lost: 0, reaction: .2, grip: 0, checking: 0 };
  expect(hint()).toBe('В погоне украсть нельзя');
  expect(g.theft.pending).toBe(false);
});

it('keeps the standing Ren menu above the doorway on the small quarters screen', () => {
  const target = pt(99,268);
  const a = arcLayout(target,{x:0,y:44,width:320,height:424},false,false,44);
  expect(a.below).toBe(false);
  expect(a.y + 160).toBeLessThan(target.y - 44);
  expect(a.x - 115).toBeGreaterThanOrEqual(0);
});
