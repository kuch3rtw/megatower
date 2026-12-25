import plan from './komachi.json';
import { project } from './camera';
import type { Room } from './layout';

type Brush = CanvasRenderingContext2D;

function light(c: Brush, x: number, y: number, r: number, tint: string, aspect = 1) {
  c.save();
  c.translate(x, y);
  c.scale(1, aspect);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, tint);
  g.addColorStop(1, tint.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.restore();
}

// Front faces of the suspended floor, in the same 2:1 projection as the tiles.
export function komachiLight(c: Brush, room: Room) {
  c.save();
  c.globalCompositeOperation = 'screen';
  for (const y of room.sideLanding ? plan.kitchenLanterns : plan.lanterns) {
    const [u,v] = project(room,.52,y,2.444);
    light(c,u,v,174,'#ff63088c');
    light(c,u,v,64,'#ffb03d75');
  }
  const [x,y,z] = plan.koi;
  if (!room.sideLanding) for (const dx of [.1,.82,1.95]) {
    const [u,v] = project(room,x+dx,y,z);
    light(c,u,v,196,'#ff4a124c');
  }
  c.restore();
}
