import { expect, it } from 'vitest';
import { bay, clear, Game, hall, pt } from '../../../src/entities/shift';
import { visibleCells } from '../../../src/pages/shift/sight';
import { receivingSign, onSign } from '../../../src/pages/shift/receiving-sign';

it('matches cell centres in both rooms, including overlapping guards, steam and low cover', () => {
  for (const inside of [false, true]) {
    const g = new Game();
    if (inside) g.startBayPractice();
    else g.start();
    for (const guard of g.guards) {
      guard.inside = inside;
      guard.pos = pt(4, 2);
    }
    const floor = inside ? bay : hall;
    for (const quiet of [false, true]) {
      g.player.quiet = quiet;
      if (quiet) g.bay.purge();
      for (let i = 0; i < 12; i++) {
        g.patrolGuard.heading = i * Math.PI / 6;
        g.watch!.heading = -g.patrolGuard.heading;
        const expected = floor.tiles.filter(p => (inside ? bay.open(p) : clear(g, p)) &&
          g.guards.some(n => n.drawsSector(g) && g.vision.visibleTo(n, p)));
        expect(visibleCells(g, inside).map(c => c.p)).toEqual(expected);
        expect(visibleCells(g, !inside)).toEqual([]);
      }
    }
  }
});

it('hides the cell behind a closed vault and reveals it when the door opens', () => {
  const g = new Game();
  g.start();
  g.watch!.inside = true;
  g.patrolGuard.pos = pt(2, 4);
  g.patrolGuard.heading = Math.PI;
  const cells = () => visibleCells(g, false).map(c => c.p);
  expect(cells()).toContainEqual(pt(2, 3));
  expect(cells()).not.toContainEqual(pt(2, 2));
  g.vault.setVaultDoor(true);
  expect(cells()).toContainEqual(pt(2, 2));
});

it('keeps the receiving sign tappable without taking over the wall below it', () => {
  for (const [width, scale] of [[320, .18], [390, .258]]) {
    const sign = receivingSign(() => pt(width - 40, 260), scale);
    expect(sign.x).toBe(sign.emitter.x);
    expect(sign.emitter.y - sign.y).toBeCloseTo(35 * sign.size);
    expect(sign.x + sign.half).toBeLessThan(width);
    expect(onSign(sign, sign)).toBe(true);
    for (const dx of [-sign.half, sign.half]) {
      expect(onSign(pt(sign.x + dx, sign.y + dx / 2), sign)).toBe(true);
      expect(onSign(pt(sign.x + dx, sign.y - dx / 2), sign)).toBe(false);
    }
    expect(onSign(sign.emitter, sign)).toBe(false);
  }
});
