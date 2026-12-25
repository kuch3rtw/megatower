import { roomSprite } from '../lab/room';
import { createInterior } from '../lab/interior';
import plan from './lobby.json';
import colour from '../../../art/home/lobby.webp';
import depth from '../../../art/home/lobbyDepth.png';
import bounds from '../../../art/home/lobby.bounds.json';

export const lobby = createInterior(plan,colour,depth,bounds);

type Brush = CanvasRenderingContext2D;
export function sprite(c: Brush, key: string, u: number, v: number) {
  const { image, anchor } = roomSprite(key);
  c.drawImage(image, u - anchor[0], v - anchor[1]);
  return {image,x:u-anchor[0],y:v-anchor[1]};
}

export function glow(c: Brush, x: number, y: number, r: number, color: string) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  c.save();
  c.globalCompositeOperation = 'screen';
  c.fillStyle = light;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
}
