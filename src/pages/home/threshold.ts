import { opening } from '../lab/service-door';
import { project } from '../lab/camera';
import { rooms } from './route';
import { offsets } from './transit';

type Brush = CanvasRenderingContext2D;

// Retract the kitchen wall across the opening, leaving jambs and lintel.
export function clipOpening(c: Brush, index: number, open: number) {
  const transform = c.getTransform();
  const door = rooms[index].exits[0];
  const [u,v] = project(rooms[index],door.x,door.y);
  c.translate(u+offsets[index].x,v+offsets[index].y);
  c.transform(-1,.5,0,1,0,0);
  c.beginPath();
  c.rect(-5000,-5000,10000,10000);
  const {edge,width,height} = opening;
  c.rect(edge,-height,(width-2*edge)*open,height+1);
  c.clip('evenodd');
  c.setTransform(transform);
}
