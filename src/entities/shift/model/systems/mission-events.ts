import type { GuardHandle, GuardView, Hearing } from '../guard';
import type {
  MessageKind, MissionEffect, ObjectResponse, ReceivingDoorView, SecurityView, VaultView,
  WarehousePropsView,
} from '../ports';
import { Point, dist, Sound, wall, bayLine } from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = Hearing & {
  readonly door10: Pick<ReceivingDoorView, 'inside'>;
  readonly vault: Pick<VaultView, 'open'>;
  readonly guards: readonly Pick<GuardHandle, 'pos' | 'hear'>[];
  readonly props: Pick<WarehousePropsView, 'barrel' | 'cart'>;
  readonly security: Pick<SecurityView, 'alarm'>;
};

export class MissionEvents extends SessionSystem<Dependencies> {
  used = new Set<string>();
  msg = '';
  until = 0;
  pulse?: { p: Point; r: number; t: number; inside: boolean };
  effect?: MissionEffect;
  audio: Sound[] = [];
  response?: ObjectResponse;
  signal(target: ObjectResponse['target'], state: ObjectResponse['state'], caption: string) {
    const g = this.context;
    this.response = { target, state, caption, time: g.time, inside: g.door10.inside };
  }
  respond(target: ObjectResponse['target'], state: ObjectResponse['state'], caption: string, text = caption) {
    this.signal(target, state, caption);
    this.note(text, 'scene');
  }
  messageKind: MessageKind = 'feedback';
  briefMessage = '';
  note(text: string, kind: MessageKind = 'feedback', brief = text) {
    const g = this.context;
    this.messageKind = kind;
    this.briefMessage = brief;
    this.msg = text;
    this.until = g.time + 2.35;
  }
  record(text: string) {
    this.used.add(text);
  }
  soundBlocked(npc: GuardView, p: Point) {
    const g = this.context;
    return npc.inside ? !bayLine(npc.pos, p) : wall(g, p, npc.pos);
  }
  noise(p: Point, r: number, inside = false) {
    const g = this.context;
    this.pulse = { p, r, t: g.time, inside };
    if (g.security.alarm || !r) return false;
    // Send the nearest available listener. Two guards investigating the same
    // tile would stack directly on top of each other and abandon both posts.
    const listeners = [...g.guards].sort((a, b) => dist(a.pos, p) - dist(b.pos, p));
    return listeners.some(npc => npc.hear(g, p, r, inside));
  }

  clearMessage() { this.msg = ''; }
  showEffect(effect: MissionEffect) { this.effect = effect; }
  clearEffect() { this.effect = undefined; }

  play(sound: Sound) {
    this.audio.push(sound);
  }

  clearAudio() { this.audio.length = 0; }

  restoreForForecast(source: this) {
    this.msg = source.msg;
    this.until = source.until;
    this.messageKind = source.messageKind;
    this.briefMessage = source.briefMessage;
    this.pulse = source.pulse && { ...source.pulse };
    this.effect = source.effect && { ...source.effect };
    this.response = source.response && { ...source.response };
    this.clearAudio();
    this.used.clear();
    for (const entry of source.used) this.used.add(entry);
  }
}
