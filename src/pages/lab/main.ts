import { Chef } from './chef';
import { cookStart, kitchen, stations } from './komachi';
import { drawAssembly, drawStove, drawWater, prepareAssembly, prepareDoor, prepareKitchen } from './room';

const prep = stations.findIndex(i => i.kind === 'prep');
const sink = stations.findIndex(i => i.kind === 'sink');
const stove = stations.findIndex(i => i.kind === 'stove');
prepareKitchen(stations);
prepareDoor(stations.find(i => i.kind === 'komachi')!);
prepareAssembly(stations[prep]);
export const chef = new Chef(stations, cookStart, kitchen);

export function cooking(ctx: CanvasRenderingContext2D, frame: Chef['frame']) {
  const effects = [
    frame.wash && drawWater(stations, sink, frame.wash, kitchen),
    frame.boil && drawStove(stations, stove, frame.boil, kitchen),
    frame.prep && drawAssembly(stations, prep, frame.prep, kitchen),
  ];
  for (const layer of effects) if (layer) ctx.drawImage(layer.image,layer.left,layer.top);
}
