import { expect, test } from 'vitest';
import { stages } from '../../../src/pages/lab/layout';
import { canvasOffset, centered, constrain, dimensions, project } from '../../../src/pages/lab/camera';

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
