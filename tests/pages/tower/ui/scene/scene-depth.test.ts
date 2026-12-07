import { describe, expect, it } from 'vitest';
import { groundBounds, occlusion, orderByOcclusion } from '../../../../../src/pages/tower/ui/scene/scene-depth';

describe('isometric occlusion', () => {
  it('uses the ground axes when a long object has a more forward centre', () => {
    const back = { bounds: { minX: 0, minY: 0, maxX: 1, maxY: 3 } };
    const front = { bounds: { minX: 1, minY: 0.3, maxX: 1.4, maxY: 0.8 } };
    expect(orderByOcclusion([front, back])).toEqual([back, front]);
    expect(orderByOcclusion([back, front])).toEqual([back, front]);
  });

  it('draws foreground furniture in front of the adjacent rear wall', () => {
    const wall = { bounds: groundBounds({ x: 3, y: 2 }, [0, 0, 0, 5]) };
    const back = { bounds: groundBounds({ x: 2, y: 2 }, [3, 1, 1.8, 2]) };
    const front = { bounds: groundBounds({ x: 3, y: 2 }, [0.2, 1, 1.5, 2]) };
    expect(orderByOcclusion([front, wall, back])).toEqual([back, wall, front]);
  });

  it('swaps how a visitor and a fixture overlap as the visitor passes', () => {
    const fixture = groundBounds({ x: 2, y: 2 }, [2, 2, 1, 1]);
    expect(occlusion(fixture, { minX: 1.8, maxX: 1.8, minY: 1.95, maxY: 1.95 })).toBe(1);
    expect(occlusion(fixture, { minX: 2.2, maxX: 2.2, minY: 2.05, maxY: 2.05 })).toBe(-1);
  });
});
