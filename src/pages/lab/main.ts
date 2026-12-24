import { doorVisibility } from './sightline';
import { serviceDoor } from './service-door';
import { paintSkyline } from '../../shared/lib/skyline';
import { dimensions, project } from './camera';
import { Chef } from './chef';
import { Diners, cookStart, furniture, passage, room, street } from './komachi';
import { attachLayers, draw, drawActor, drawAssembly, drawStove, drawWater, prepareAssembly,
  prepareDoor, prepareKitchen, ready, showLayers } from './room';
import entry from '../../../art/komachi-room/entrance/entry.json';

const scene = document.getElementById('room')!;
const canvas = scene.querySelector('canvas')!;
const ctx = canvas.getContext('2d')!;
const stage = document.querySelector('main')!;
const sky = document.querySelector<HTMLCanvasElement>('#skyline')!;
const status = document.querySelector('output')!;
const door = document.getElementById('entrance')!;
const [u, v] = project(room, street.x + entry.span / 2, room.rows);
door.style.transform = `translate(${u - entry.wallAnchor[0]}px,${v - entry.wallAnchor[1]}px)`;
Object.assign(canvas, dimensions(room));
attachLayers(scene);
new ResizeObserver(() => {
  const scale = Math.min(stage.clientWidth / (canvas.width - 128), stage.clientHeight / canvas.height, 1);
  const x = (stage.clientWidth - canvas.width * scale) / 2;
  const y = (stage.clientHeight - canvas.height * scale) / 2;
  scene.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
  paintSkyline(sky, sky.clientWidth, sky.clientHeight, Math.min(devicePixelRatio, 2));
}).observe(stage);

const diners = new Diners();
const slider = door.querySelectorAll('img')[1];
const chef = new Chef(furniture, cookStart, room);
const prep = furniture.findIndex(i => i.kind === 'prep');
const sink = furniture.findIndex(i => i.kind === 'sink');
const stove = furniture.findIndex(i => i.kind === 'stove');
prepareKitchen(furniture);
prepareDoor(furniture.find(i => i.kind === 'komachi')!);
prepareAssembly(furniture[prep]);
let previous = 0, painted = '';
function render(now: number) {
  const dt = Math.min(.08, (now - previous) / 1000);
  chef.tick(dt);
  diners.tick(dt);
  const walker = diners.walker;
  const slide = diners.door * entry.travel;
  slider.style.transform = `translate(${128*slide}px,${64*slide}px)`;
  door.style.opacity = String(doorVisibility(room,{x:street.x+1,y:room.rows},diners.sightlines));
  previous = now;
  const frame = chef.frame;
  const key = frame.door + '/' + frame.bowlOnTable + diners.key;
  if (key !== painted) {
    draw(ctx, room, furniture, frame.door, diners.visits, frame.bowlOnTable);
    serviceDoor(ctx,room,0,passage.y,0);
    painted = key;
  }
  showLayers([
    frame.wash ? drawWater(furniture, sink, frame.wash, room) : undefined,
    frame.boil ? drawStove(furniture, stove, frame.boil, room) : undefined,
    frame.prep ? drawAssembly(furniture, prep, frame.prep, room) : undefined,
    drawActor(furniture, frame, room),
    walker ? drawActor(furniture, walker, room) : undefined,
  ]);
  requestAnimationFrame(render);
}
ready.then(() => {
  status.hidden = true;
  requestAnimationFrame(render);
}).catch(() => { status.textContent = 'Не удалось загрузить лапшичную.'; });
