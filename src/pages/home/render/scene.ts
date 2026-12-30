import { previewTarget } from '../../../shared/ren/walk';
import { project } from '../../lab/camera';
import { inside } from '../../lab/layout';
import { rooms } from '../route';
import type { Cell } from '../../lab/path';
import { ductFrame } from '../duct';
import { drawDuct } from '../duct-view';
import { type HubCamera, camera, diningOpening, duration, ease, offsets, origins, position, serviceOpening, shopOpening, world } from '../transit';
import type { DiningView, HubFrame } from './frame';
import { createRoomPainter, paintLobby } from './room';
import { createRunner } from './runner';

const closed = [0, 0, 0, 0] as const;

export function createHubScene(canvas: HTMLCanvasElement, frame: HubFrame, diners: DiningView, lens: HubCamera) {
  const ctx = canvas.getContext('2d')!;
  const runner = createRunner(frame);
  const room = createRoomPainter(frame, diners, runner);
  const openings = [0, 0, 0, 0];

  function crossingActor(index: number, feet: Cell) {
    ctx.save();
    ctx.translate(offsets[index].x, offsets[index].y);
    runner.draw(ctx, index, feet);
    ctx.restore();
  }

  function draw() {
    const { index, trip, movement } = frame;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const vent = trip?.duct ? ductFrame(trip, w, h) : undefined;
    const view = lens.apply(vent?.view ?? camera(index, trip, w, h), trip?.elapsed);
    if (vent) vent.view = view;
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(canvas.width/w, canvas.height/h);
    ctx.translate(w/2, (h - 42)/2);
    ctx.scale(view.scale, view.scale);
    ctx.translate(-view.x, -view.y);
    runner.silhouette.clear();
    if (vent) {
      drawDuct(ctx, vent, c => room.paint(c, vent.side, 1, closed, vent.p, vent), runner.duct(vent));
      return vent.angle;
    }

    const feet = trip ? position(trip) : world(index, movement.pos);
    openings[1] = serviceOpening(index, movement.pos, trip);
    openings[2] = diningOpening(index, movement.pos, trip);
    openings[3] = shopOpening(index, movement.pos, trip);
    if (trip) {
      const front = Math.max(trip.from, trip.to);
      const t = trip.elapsed / duration;
      const arriving = ease(Math.min(1, t/.32)), leaving = ease(Math.min(1, (1-t)/.32));
      room.paint(ctx, front - 1, front === index ? arriving : leaving, openings, feet);
      // Draw Ren once, against the depth map on his side of the threshold.
      const behind = front <= 2 ? feet.x + .5 < origins[front].x : feet.y + .5 < origins[front].y;
      if (behind) crossingActor(front - 1, feet);
      const reveal = front === index ? 1 - t : t;
      room.paint(ctx, front, ease(Math.min(1, reveal/(front <= 2 ? .5 : .32))), openings, feet);
      if (!behind) crossingActor(front, feet);
    } else {
      room.paint(ctx, index, 1, openings, feet);
      // The held cursor stays above actors and props, even on a blocked tile.
      const cell = frame.preview;
      if (frame.selecting && cell && inside(cell.x, cell.y, rooms[index])) {
        const [u,v] = project(rooms[index],cell.x+.5,cell.y+.5);
        ctx.save();
        ctx.setTransform(canvas.width/w, 0, 0, canvas.height/h, 0, 0);
        previewTarget(ctx, { x:frame.left+u*frame.scale, y:frame.top+v*frame.scale }, !!movement.previewPath(cell));
        ctx.restore();
      }
    }
    return frame.angle;
  }

  return {
    draw,
    lobby: () => paintLobby(ctx, frame.planter),
    runner: runner.travel,
    silhouette: runner.silhouette,
    load: runner.load,
    release: runner.release,
    get doorFaded() { return room.doorFaded; },
  };
}
