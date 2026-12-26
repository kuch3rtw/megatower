import { walkHoldLabel } from '../../../shared/ren/walk-hold';
import { labelWidth, paintLabel } from '../../../shared/ren/label';
import { walkColor } from '../../../shared/ren/walk';
import { inside } from '../../lab/layout';
import { showWalk } from '../guidance';
import { rooms } from '../route';
import type { Brush, HubFrame, Viewport } from './frame';

export function guidance(ctx: Brush, view: Viewport & Pick<HubFrame, 'index' | 'movement' | 'preview' | 'selecting'>, depth: Uint8Array) {
  const { index, movement, preview, left, top, scale } = view;
  const area = rooms[index];
  // The door is the destination. Leave its sill and approach unmarked.
  if (!preview && movement.exit) return movement.exit;
  const steps = preview && movement.previewPath(preview);
  showWalk(ctx,area,depth,scale,movement.pos,movement.path,steps,view.selecting);
  if (preview && (view.selecting || inside(preview.x,preview.y,area))) {
    const text = view.selecting ? walkHoldLabel(!!steps) : steps ? ('label' in preview ? preview.label : 'Идти') : 'Нет прохода';
    ctx.save();
    ctx.scale(1/scale,1/scale);
    paintLabel(ctx,(ctx.canvas.clientWidth/2-left),20-top,labelWidth(ctx,text),text,steps ? walkColor : '#ffca76');
    ctx.restore();
  }
  return steps ? preview : movement.path.at(-1);
}
