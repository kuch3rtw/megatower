import { dimensions, project } from '../../lab/camera';
import { clearJambs, createInterior, rebuildJambs, sceneFor } from '../../lab/interior';
import { drawKitchen, suspendKomachi } from '../../lab/room';
import { serviceLanding } from '../../lab/service-door';
import { releaseGuidance } from '../guidance';
import { glow, lobby } from '../interior';
import { rooms } from '../route';
import quartersUrl from '../../../../art/home/quarters.webp';
import quartersDepth from '../../../../art/home/quartersDepth.png';
import quartersBounds from '../../../../art/home/quarters.bounds.json';
import { BackdropCache } from './cache';

const [home, kitchen] = rooms;
export const quarters = createInterior(home, quartersUrl, quartersDepth, quartersBounds);
const interiors = [quarters, sceneFor(kitchen), sceneFor(rooms[2]), lobby];
export const interior = (index: number) => interiors[index];

const homeBase = new BackdropCache(dimensions(home), ctx => {
  ctx.drawImage(quarters.interior, 0, 0);
  serviceLanding(ctx, home, home.columns, home.exits[0].y);
  glow(ctx, ...project(home, 4.485, .57, 1.34), 115, '#ff912a66');
  glow(ctx, ...project(home, 3.5, .36, 1.39), 108, '#38dfff30');
});

const kitchenBase = new BackdropCache(dimensions(kitchen), (ctx, door, bowl) => {
  drawKitchen(ctx, kitchen, kitchen.items, door, bowl);
  serviceLanding(ctx, kitchen, kitchen.columns, kitchen.exits[1].y);
});

// Match the canvas sampling used for the other rooms at fractional scales.
const lobbyBase = new BackdropCache(dimensions(rooms[3]), ctx => ctx.drawImage(lobby.interior, 0, 0));

export const homeBackground = () => homeBase.get();
export const lobbyBackground = () => lobbyBase.get();
export const kitchenBackground = (door: number, bowl: boolean) => kitchenBase.get(door, bowl);

export function suspendRooms() {
  const reload = suspendKomachi();
  clearJambs();
  releaseGuidance(rooms);
  homeBase.release();
  kitchenBase.release();
  lobbyBase.release();
  for (const scene of interiors) scene.release();
  return async () => {
    await Promise.all([reload(), ...interiors.map(scene => scene.load())]);
    rebuildJambs();
  };
}
