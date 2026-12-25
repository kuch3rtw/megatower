import { project } from '../../lab/camera';
import { cooking } from '../../lab/main';
import type { Cell } from '../../lab/path';
import { drawActor, seatedLayer } from '../../lab/room';
import { plantFrame } from '../duct-view';
import { sprite } from '../interior';
import { expansion } from '../lobby.json';
import { rooms } from '../route';
import type { Brush, DiningView, HubFrame } from './frame';
import { DepthLayers } from './layers';
import type { Runner } from './runner';

type Layer = { carrier: NonNullable<DiningView['carrier']> } | 'ren' | 'courier' | Parameters<typeof drawActor>[1] | {
  image: HTMLCanvasElement | HTMLImageElement; left: number; top: number;
};

export function createActors(
  view: Pick<HubFrame, 'time' | 'trip' | 'movement'>,
  diners: Pick<DiningView, 'visits' | 'walker' | 'carrier'>,
  runner: Pick<Runner, 'draw' | 'cover' | 'drawCarrier'>,
) {
  const layers = new DepthLayers<Layer>();
  return function paint(ctx: Brush, index: number, feet: Cell, shifted: number, cook?: HubFrame['cook']) {
    const area = rooms[index];
    const plant = plantFrame(index, shifted);
    if (plant) layers.add(plant.depth, plant);
    if (!view.trip) {
      const { x, y } = view.movement.pos;
      layers.add(x + y + 1, 'ren');
    }
    const courierX = index === 3 ? (view.time * 1.6) % area.columns : 0;
    if (cook) {
      cooking(ctx, cook);
      layers.add(cook.x + cook.y + 1, cook);
    } else if (index === 2) {
      for (const guest of diners.visits) {
        const seat = seatedLayer(area, guest);
        if (seat) layers.add(seat.depth, seat);
      }
      const carrier = diners.carrier;
      if (carrier) layers.add(carrier.x + carrier.y, {carrier});
      const walker = diners.walker;
      if (walker) layers.add(walker.x + walker.y, walker);
    } else if (courierX > 0) {
      layers.add(courierX + expansion.y + .5, 'courier');
    }

    layers.paint(layer => {
      if (layer === 'ren') {
        runner.draw(ctx, index, feet);
      } else if (layer === 'courier') {
        ctx.save();
        ctx.globalAlpha *= Math.min(1, Math.max(0, courierX - 1), area.columns - courierX);
        const key = 'courier_' + Math.floor(courierX % 1 * 8) + '_90';
        const courier = sprite(ctx, key, ...project(area, courierX, expansion.y + .5));
        runner.cover(courier.image, courier.x, courier.y, ctx.globalAlpha);
        ctx.restore();
      } else if ('carrier' in layer) {
        runner.drawCarrier(ctx,layer.carrier);
      } else if ('image' in layer) {
        ctx.drawImage(layer.image, layer.left, layer.top);
        if (!view.trip) runner.cover(layer.image, layer.left, layer.top, ctx.globalAlpha);
      } else {
        drawActor(area.items, layer, area, ctx, runner.cover);
      }
    });
  };
}
