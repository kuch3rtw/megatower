import { labelWidth, paintLabel } from '../../../shared/ren/label';
import { walkColor } from '../../../shared/ren/walk';
import { project } from '../../lab/camera';
import { inside } from '../../lab/layout';
import { sideDoor } from '../exit-controls';
import { showWalk } from '../guidance';
import { rooms } from '../route';
import type { Brush, HubFrame, Viewport } from './frame';

export function guidance(ctx: Brush, view: Viewport & Pick<HubFrame, 'index' | 'movement' | 'preview'>, depth: Uint8Array) {
  const { index, movement, preview, left, top, scale } = view;
  const area = rooms[index];
  for (const exit of area.exits) {
    if (index !== 2 || exit.to === 1) continue;
    const [u, v] = project(area, exit.x + .5, exit.y + .5);
    ctx.save();
    ctx.translate(u, v);
    ctx.transform(exit.y === area.rows - 1 ? -1 : 1, .5, 0, 1, 0, 0);
    ctx.fillStyle = '#9fffe3';
    for (let i = 0; i < 2; i++) {
      const x = 12 + i * 32;
      ctx.beginPath();
      ctx.moveTo(x - 23, -17);
      ctx.lineTo(x, 0);
      ctx.lineTo(x - 23, 17);
      ctx.lineTo(x - 10, 17);
      ctx.lineTo(x + 13, 0);
      ctx.lineTo(x - 10, -17);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const p of area.exits) {
    if (sideDoor(index, p) || p===movement.exit || p===preview) continue;
    const [u, v] = project(area, p.x + .5, p.y + .5);
    ctx.fillStyle = '#73ffde77';
    ctx.beginPath();
    ctx.ellipse(u,v,67,32,0,0,Math.PI*2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#93ffde';
    ctx.stroke();
    ctx.fill();
  }
  const steps = preview && movement.previewPath(preview);
  showWalk(ctx,area,depth,scale,movement.pos,movement.path,steps);
  if (preview && inside(preview.x,preview.y,area)) {
    const text = steps ? ('label' in preview ? preview.label : 'Идти') : 'Нет прохода';
    ctx.save();
    ctx.scale(1/scale,1/scale);
    paintLabel(ctx,(ctx.canvas.clientWidth/2-left),20-top,labelWidth(ctx,text),text,steps ? walkColor : '#ffca76');
    ctx.restore();
  }
  return steps ? preview : movement.path.at(-1);
}
