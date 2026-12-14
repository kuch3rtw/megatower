import { expect, test } from 'vitest';
import { stages } from '../../../src/pages/lab/layout';
import { canvasOffset, centered, constrain, dimensions, markerPosition, project } from '../../../src/pages/lab/camera';

test.each([[390,570],[1280,538],[844,270]])('expansion keeps kitchen pixels fixed in a %i × %i viewport', (w,h) => {
  const base = dimensions(stages[0]);
  for (const zoom of [1/1.15,1,1.25,2.4,4]) {
    const scale = 1.15*zoom*Math.min(w/base.width,h/base.height);
    for (const pan of [-3000,0,85,3000]) {
      let camera = constrain(0,scale,w,h,pan,-pan);
      const positions = stages.map((room,i) => {
        camera = constrain(i,scale,w,h,camera.x,camera.y);
        const {left,top} = canvasOffset(room,scale);
        const [u,v] = project(room,2,1);
        return [camera.x+left+u*scale, camera.y+top+v*scale];
      });
      for (const [x,y] of positions) {
        expect(x).toBeCloseTo(positions[0][0]);
        expect(y).toBeCloseTo(positions[0][1]);
      }
    }
  }
});

test('explicit overview centers each full canvas', () => {
  for (const room of stages) {
    const {x,y} = centered(room,.4);
    const {left,top} = canvasOffset(room,.4);
    const {width,height} = dimensions(room);
    expect(left+x).toBeCloseTo(-width*.2);
    expect(top+y).toBeCloseTo(-height*.2);
  }
});

test('three action markers fit below the queue on a short screen', () => {
  const occupied = [{left:5,top:8,right:315,bottom:54}];
  for (const x of [146,90,188]) {
    const pin = markerPosition(x,x===146 ? 43 : 89,320,348,occupied)!;
    expect(pin.y-40).toBeGreaterThanOrEqual(54);
    expect(occupied.every(r => pin.x+38<=r.left || pin.x-38>=r.right || pin.y-40>=r.bottom)).toBe(true);
    occupied.push({left:pin.x-38,right:pin.x+38,top:pin.y-40,bottom:pin.y});
  }
  expect(markerPosition(-1,40,320,348,[])).toBeUndefined();
});
