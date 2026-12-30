import { RoomLayout, type Point } from '../../../entities/shift';
import plan from './layout.json';

export const point = ([x,y]:number[]):Point => ({x,y});
export const names = ['sorting','vault'] as const;
export type Area = typeof names[number];
export function layout(area:Area) {
  const room = plan.rooms[area];
  const high:number[][]=[], low:number[][]=[];
  for(const [id,rect] of Object.entries(room.fixtures)){
    (['intake','belt','tray','inspection'].includes(id)?high:low).push(rect);
  }
  return new RoomLayout({floor:room.floor, stock:room.stock, coverShape:'square',
    high,low,rail:area==='sorting' ? plan.rail : undefined});
}
export const rooms = {sorting:layout('sorting'),vault:layout('vault')};
class SortingDeck extends RoomLayout {
  override canStep(a:Point,b:Point,blocked?: (a:Point,b:Point)=>boolean) {
    return super.canStep(a,b,blocked) && !plan.closedEdges.some(([u,v])=>
      (a.x===u[0] && a.y===u[1] && b.x===v[0] && b.y===v[1]) ||
      (b.x===u[0] && b.y===u[1] && a.x===v[0] && a.y===v[1]));
  }
}
export const deck = new SortingDeck({
  floor:names.flatMap(id=>plan.rooms[id].floor), stock:names.flatMap(id=>[...plan.rooms[id].stock]),
  high:names.flatMap(id=>Object.values(plan.rooms[id].fixtures)), low:[], coverShape:'round', rail:plan.rail,
});

// A walk to the far landing is an explicit choice of the service passage.
// Ordinary destinations continue to use the bridge.
export function planRoute(from:Point, to:Point, avoid?:Point) {
  const block=(_:Point,b:Point)=>b.x===avoid?.x && b.y===avoid.y;
  const [near,far]=deck.rail!.landings;
  const service=(p:Point)=>p.x===far.x && p.y>=plan.bypass[1][1] && p.y<=far.y;
  const byRail=(p:Point)=>service(p) || p.x===far.x && p.y===plan.bypass[1][1]-1;
  const onFloor=(p:Point)=>rooms.sorting.contains(p) && !service(p);
  const leaving=byRail(from) && onFloor(to);
  if (leaving || onFloor(from) && byRail(to)) {
    const [a,b]=leaving?[far,near]:[near,far];
    const approach=deck.route(from,a,block);
    const exit=deck.route(b,to,block);
    if(approach && exit && !block(a,b)) return [...approach,b,...exit];
  }
  return deck.route(from,to,block);
}
