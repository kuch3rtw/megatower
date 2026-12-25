import { project } from './camera';
import type { Room } from './layout';

type Point = {x:number;y:number};

// Distance in projected pixels, including the head and shoulders above the
// ground anchor. A character can be behind a door several tiles away.
export function doorVisibility(room:Room, center:Point, actors:Point[], targetCell?:Point) {
  const [u,v] = project(room,center.x,center.y);
  let visibility = 1;
  function reveal(px:number,py:number,aboveFloor:number) {
    const [x,y] = project(room,px,py);
    const gap = Math.max(Math.abs(x-u)-199, v-y-514, y-v-aboveFloor);
    visibility = Math.min(visibility,Math.max(0,gap/74));
  }
  for (const actor of actors) reveal(actor.x,actor.y,325);
  // The destination is a floor ellipse, centred half a tile from the cell origin.
  if (targetCell) reveal(targetCell.x+.5,targetCell.y+.5,100);
  return .09 + .91*visibility;
}
