import { project } from '../../lab/camera';
import { cooking } from '../../lab/main';
import type { Cell } from '../../lab/path';
import { drawActor, drawInterior } from '../../lab/room';
import { serviceDoor } from '../../lab/service-door';
import { doorVisibility } from '../../lab/sightline';
import type { DuctFrame } from '../duct';
import { drawHatch, plantFrame } from '../duct-view';
import { furnishings } from '../furniture-view';
import { liftDoors } from '../lift-view';
import { shop } from '../lobby.json';
import { rooms } from '../route';
import { shopDoor } from '../shop-door';
import { clipOpening } from '../threshold';
import { duration, ease, framing, offsets, origins } from '../transit';
import { createActors } from './actors';
import { homeBackground, interior, kitchenBackground, lobbyBackground, quarters } from './backdrops';
import type { Brush, DiningView, HubFrame } from './frame';
import { exitSign, paintSign } from '../exit-controls';
import { guidance } from './guidance';
import type { Runner } from './runner';

const [, kitchen, hall] = rooms;

// Sample the kitchen in the same projection through the dining room aperture.
function kitchenWindow(ctx: Brush, frame: HubFrame['cook']) {
  const end = hall.exits[0].y;
  const start = end - kitchen.sideLanding!.y;
  ctx.save();
  ctx.translate(offsets[2].x, offsets[2].y);
  ctx.beginPath();
  ctx.moveTo(...project(hall, 0, start, 1.12));
  ctx.lineTo(...project(hall, 0, end, 1.12));
  ctx.lineTo(...project(hall, 0, end, 2.44));
  ctx.lineTo(...project(hall, 0, start, 2.44));
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#122933';
  ctx.fill();
  ctx.translate(offsets[1].x - offsets[2].x, offsets[1].y - offsets[2].y);
  ctx.drawImage(kitchenBackground(frame.door, frame.bowlOnTable), 0, 0);
  cooking(ctx, frame);
  drawActor(kitchen.items, frame, kitchen, ctx);
  ctx.restore();
}

export function paintLobby(ctx: Brush, shifted: number) {
  shopDoor(ctx, rooms[3], shop.x, shop.y, 0, 1);
  ctx.drawImage(lobbyBackground(), 0, 0);
  if (shifted) drawHatch(ctx, 3, 0);
  const plant = plantFrame(3, shifted);
  if (plant) ctx.drawImage(plant.image, plant.left, plant.top);
}

export function createRoomPainter(view: HubFrame, diners: DiningView, runner: Pick<Runner, 'draw' | 'cover' | 'drawCarrier'>) {
  const actors = createActors(view, diners, runner);
  let doorFaded = false;

  function foreground(ctx: Brush, i: number, feet: Cell, openings: readonly number[], opacity: number,
    target?: Cell, vent?: DuctFrame) {
    const { trip } = view;
    const area = rooms[i];
    const playerFeet = { x: feet.x - origins[i].x + .5, y: feet.y - origins[i].y + .5 };
    if (i <= 1 && (!trip || vent || Math.max(trip.from, trip.to) === i)) {
      const y = area.exits.at(-1)!.y;
      const visibility = doorVisibility(area, { x: area.columns, y: y + 1 }, [playerFeet], target);
      if (i === 0) doorFaded = visibility < .4;
      serviceDoor(ctx, area, area.columns, y, openings[i + 1], visibility * opacity);
    }
    if (i === 2 && (!trip || Math.max(trip.from, trip.to) === 2)) {
      const x = area.exits[1].x;
      const sight = diners.sightlines;
      sight.push(playerFeet);
      const visibility = doorVisibility(area, { x: x + 1, y: area.rows }, sight, target);
      shopDoor(ctx, area, x, area.rows, Math.max(diners.door, openings[3]), visibility);
    }
  }

  function paint(ctx: Brush, i: number, opacity: number, openings: readonly number[], feet: Cell, vent?: DuctFrame) {
    const { trip } = view;
    const sharedDoor = trip && i === Math.max(trip.from, trip.to);
    if (opacity <= 0 && !sharedDoor) return;
    const area = rooms[i], offset = offsets[i];
    const cook = area === kitchen ? view.cook : undefined;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.save();
    if (i === 3) {
      // The vending machine and wall returns stand in front of this frame.
      ctx.save();
      ctx.translate(offset.x, offset.y);
      ctx.globalAlpha = sharedDoor ? .1 + .9 * opacity : opacity;
      shopDoor(ctx, area, shop.x, shop.y, openings[i], 1);
      ctx.restore();
    }
    if ((i === 1 || i === 2) && openings[i]) clipOpening(ctx, i, openings[i]);
    if (area === hall) {
      if (!trip || Math.min(trip.from, trip.to) !== 1) kitchenWindow(ctx, view.cook);
      ctx.translate(offset.x, offset.y);
      drawInterior(ctx, hall);
    } else {
      const base = cook ? kitchenBackground(cook.door, cook.bowlOnTable) : i === 0 ? homeBackground() : lobbyBackground();
      ctx.drawImage(base, offset.x, offset.y);
    }
    ctx.restore();
    ctx.translate(offset.x, offset.y);
    const shifted = vent ? 1 : i === view.index ? view.planter : 0;
    if (shifted > 0) drawHatch(ctx, i, vent?.open ?? 0);
    // Finish the rear jamb before drawing the route and depth-sorted actors.
    if (area === kitchen || area === hall) {
      serviceDoor(ctx, area, 0, area.exits[0].y, openings[i], sharedDoor ? .09 + .91 * opacity : opacity);
    }
    if (i === 3) liftDoors(ctx);
    if (i === 0) furnishings(ctx, quarters.depth, view.furniture);
    const target = trip ? undefined : guidance(ctx, view, interior(i).depth);
    actors(ctx, i, feet, shifted, cook);
    foreground(ctx, i, feet, openings, opacity, target, vent);
    // Opposite faces share a lintel. Fade the old text before revealing its reverse.
    if (trip) {
      const t=trip.elapsed/duration;
      const visible=vent ? 1-vent.pose.drop : (i===trip.from ? 1-t : t);
      ctx.globalAlpha*=ease(Math.max(0,Math.min(1,(visible-.7)/.3)));
    }
    if (ctx.globalAlpha>0) {
      const scale=vent?.view.scale ?? (trip ? framing(i,ctx.canvas.clientWidth,ctx.canvas.clientHeight).scale : view.scale);
      for (const exit of area.exits) paintSign(ctx,exitSign(i,exit,scale),view.time);
    }
    ctx.restore();
  }

  return { paint, get doorFaded() { return doorFaded; } };
}
