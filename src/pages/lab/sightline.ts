import { project } from './camera';
import type { Room } from './layout';

type Point = {x:number;y:number};

// Distance in projected pixels, including the head and shoulders above the
// ground anchor. A character can be behind a door several tiles away.
export function doorVisibility(room:Room, center:Point, actors:Point[]) {
  const [u,v] = project(room,center.x,center.y);
  let visibility = 1;
  for (const actor of actors) {
    const [x,y] = project(room,actor.x,actor.y);
    const gap = Math.max(Math.abs(x-u)-199, v-y-514, y-v-325);
    visibility = Math.min(visibility,Math.max(0,gap/74));
  }
  return .09 + .91*visibility;
}
