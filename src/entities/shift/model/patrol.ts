import type { Point } from './world';
import type { Room } from './rooms';

export type Activity = 'visor' | 'strap' | 'tablet' | 'inspect' | 'stretch' | 'reader';
export type Stop = Readonly<{
  p: Point;
  face: number;
  wait: number;
  approachSpeed?: number;
  activity?: Activity;
  busy?: boolean;
  title?: string;
  name?: string;
  enter?: Room;
}>;

// Routes are shared descriptions. The current stop, timer and posture live
// on each guard, including the copies used by the optics forecast.
export class PatrolRoute {
  private labels = new Map<string, number>();
  constructor(readonly stops: readonly Stop[], readonly speed = 1.55) {
    if (!stops.length || !(speed > 0)) throw Error('A patrol needs stops and a positive speed');
    stops.forEach(({ name, wait }, i) => {
      if (wait < 0) throw Error('Negative patrol wait');
      if (!name) return;
      if (this.labels.has(name)) throw Error('Duplicate patrol stop ' + name);
      this.labels.set(name, i);
    });
  }

  index(name: string) {
    const i = this.labels.get(name);
    if (i === undefined) throw Error('Unknown patrol stop ' + name);
    return i;
  }

  next(i: number) {
    return (i + 1) % this.stops.length;
  }
}

const p = (x: number, y: number) => ({x, y});
const pi = Math.PI;
export const warehouseRoute = new PatrolRoute([
  { p: p(4,3), face: .43, wait: 3.3, title: 'Контролирует вход', name: 'entrance', activity: 'visor' },
  { p: p(2,3), face: pi, wait: 3.0, title: 'Проверяет дверь', activity: 'reader', busy: true },
  { p: p(5,4), face: .6, wait: 2.4, title: 'Смотрит на лифт', activity: 'strap' },
  { p: p(5,1), face: pi, wait: 4.7, title: 'Читает накладную', activity: 'tablet', busy: true },
  { p: p(4,2), face: -1.9, wait: 2.9, title: 'Сверяет груз', name: 'cargo', activity: 'inspect', busy: true },
  { p: p(2,4), face: -.25, wait: 3.2, title: 'Проверяет проход', activity: 'stretch' },
], 1.36);

export function receivingRoute(door: { hall: Point; room: Point }, belt: Point, card: Point, mount: Point) {
  return new PatrolRoute([
    { p: door.hall, wait: .9, face: pi, activity: 'reader', name: 'reader', enter: 'bay' },
    { p: p(5,6), wait: .7, face: pi, activity: 'visor' },
    { p: p(5,1), wait: 0, face: -pi/2 },
    { p: p(4,1), wait: 0, face: pi },
    { p: p(4,-1), wait: .58, face: pi, activity: 'inspect' },
    { p: p(4,1), wait: 0, face: pi/2 },
    { p: belt, wait: 1.7, face: pi, name: 'desk', activity: 'tablet' },
    { p: p(6,2), wait: 0, face: pi },
    { p: p(1,2), wait: 2.25, face: -pi/2, name: 'crossAisle', approachSpeed: 1.32, activity: 'visor' },
    { p: card, wait: 2.7, face: Math.atan2(mount.x-card.x, mount.y-card.y), activity: 'inspect' },
    { p: p(1,2), wait: .6, face: 0 },
    { p: p(5,2), wait: 1.7, face: -pi/2, name: 'returnAisle', activity: 'strap' },
    { p: p(5,5), wait: 0, face: 0 },
    { p: p(6,5), wait: 0, face: pi/2 },
    { p: p(6,6), wait: .08, face: pi/2 },
    { p: door.room, wait: .2, face: 0, name: 'exit', enter: 'hall' },
    { p: p(5,1), wait: 2.4, face: pi, activity: 'tablet' },
    { p: p(4,1), wait: 2, face: pi, activity: 'stretch' },
    { p: p(6,1), wait: 0, face: 0 },
    { p: p(6,2), wait: 3, face: -pi/2, activity: 'strap', name: 'start' },
  ]);
}

// A single forecasted stop, expressed in simulation time. Never follows a
// moving guard or retargets the player after confirmation.
export type Interception = {
  id: 'patrol' | 'watch';
  inside: boolean;
  cell: Point;
  stop: Stop;
  path: { p: Point; time: number }[];
  depart: number;
  ready: number;
  end: number;
  heardAt: number;
};
