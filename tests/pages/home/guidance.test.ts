import { expect, it } from 'vitest';
import { previewTrace, walkColor, walkTrace } from '../../../src/shared/ren/walk';

it('keeps the preview and live path aligned and colours each exposed step separately', () => {
  const strokes:unknown[] = [];
  let points:number[][] = [];
  const pen = {
    strokeStyle: '', dash: [] as number[],
    save() {}, restore() {},
    setLineDash(dash:number[]) { this.dash = dash; },
    beginPath() { points = []; },
    moveTo(x:number,y:number) { points.push([x,y]); },
    lineTo(x:number,y:number) { points.push([x,y]); },
    stroke() { strokes.push([points,this.strokeStyle,this.dash]); },
  };
  const ctx = pen as unknown as CanvasRenderingContext2D;
  const start = {x:5.5,y:0};
  const cells = [{x:1,y:0},{x:1,y:1}];
  const project = ({x,y}:typeof start) => ({x:x*10,y:y*10});
  const target = previewTrace(ctx,start,cells,project);
  expect(strokes.at(-1)).toEqual([[[5.5,0],[10,0],[10,10]],walkColor,[6,4]]);
  const end = walkTrace(ctx,start,cells,project,cell => cell.y ? 'red' : walkColor);
  expect(end).toEqual(target);
  expect(strokes.slice(-2)).toEqual([
    [[[5.5,0],[10,0]],walkColor,[3,5]],
    [[[10,0],[10,10]],'red',[3,5]],
  ]);
  expect(walkTrace(ctx,start,[],project)).toBeUndefined();
});
