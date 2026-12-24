import type { GuardView } from '../guard';
import type { Point, Item, Machine, Sound } from '../world';

export type MessageKind = 'advice' | 'feedback' | 'speech' | 'system' | 'action' | 'terminal' | 'scene';

export type ResponseTarget = '09' | '10' | 'ren' | 'cabinet' | 'light' | 'radio' | 'cart' | 'barrel' | 'locker' | Machine;
export type ObjectResponse = {
  target: ResponseTarget;
  state: 'accepted' | 'denied' | 'blocked';
  caption: string;
  time: number;
  inside: boolean;
};

export type MissionEffect = {
  item?: Item;
  p: Point;
  q: Point;
  t: number;
  badge?: '10';
  kind: 'use' | 'blink' | 'magnet' | 'cart' | 'drop' | 'steal' | 'scan';
};

export interface EventsView {
  readonly used: ReadonlySet<string>;
  readonly msg: string;
  readonly until: number;
  readonly effect?: Readonly<MissionEffect>;
  readonly messageKind: MessageKind;
  readonly briefMessage: string;
  soundBlocked(npc: GuardView, p: Point): boolean;
}

export interface EventsCommands {
  signal(target: ResponseTarget, state: ObjectResponse['state'], caption: string): void;
  respond(target: ResponseTarget, state: ObjectResponse['state'], caption: string, text?: string): void;
  note(text: string, kind?: MessageKind, brief?: string): void;
  record(text: string): void;
  noise(p: Point, r: number, inside?: boolean): boolean;
  clearMessage(): void;
  showEffect(effect: MissionEffect): void;
  clearEffect(): void;
  play(sound: Sound): void;
}
