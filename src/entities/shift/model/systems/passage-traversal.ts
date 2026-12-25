import { hall } from '../rooms';
import type { Item } from '../world';
import type { GuardView } from '../guard';
import type {
  CargoCommands, CargoView, DevicesCommands, EventsCommands, PatrolView, PlayerCommands, PlayerView, RoutesView, TargetsView,
  ReceivingDoorCommands, ReceivingDoorView, VentilationCommands, VentilationView,
} from '../ports';
import {
  Point, dist, angle, same, fixed, tunnelCover, receivingLandings, Crossing, caseImpact, Passage,
  otherSide, advance, duct, names,
} from '../world';
import { SessionSystem } from './mission-system';

type Dependencies = {
  readonly devices: Pick<DevicesCommands, 'releaseSteam'>;
  readonly capture: boolean;
  readonly cargo: Pick<CargoView, 'canPickUp' | 'carried' | 'parcel'> &
    Pick<CargoCommands, 'catchAfterJump' | 'throwAcross'>;
  readonly door10: Pick<ReceivingDoorView, 'inside'> & Pick<ReceivingDoorCommands, 'enterRoom'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'noise' | 'note' | 'play' | 'record' | 'showEffect'>;
  readonly patrol: Pick<PatrolView, 'next'>;
  readonly patrolGuard: GuardView;
  readonly player: Pick<PlayerView, 'pos' | 'quiet'> &
    Pick<PlayerCommands, 'face' | 'finishStep' | 'headTo' | 'relocate' | 'select' | 'stop'>;
  readonly routes: Pick<RoutesView, 'walkRoute' | 'clear'>;
  readonly targets: Pick<TargetsView, 'near'>;
  readonly time: number;
  readonly ventilation: Pick<VentilationView, 'changingFloor' | 'inside'> &
    Pick<VentilationCommands, 'changeLevel'>;
  readonly watch?: GuardView;
};

export class PassageTraversal extends SessionSystem<Dependencies> {
  exit(id: Passage, from: Point) {
    const g = this.context;
    if (!g.door10.inside) return otherSide(id, from);
    const [a, b] = receivingLandings;
    if (id === 'rail') return same(from, a) ? b : same(from, b) ? a : undefined;
  }
  transit?: Crossing;
  get exposedAtTunnel() {
    return this.transit?.id === 'tunnel' &&
      (this.progress <= tunnelCover.start || this.progress >= tunnelCover.end);
  }
  get waitingInside() {
    return this.transit?.heldAt !== undefined;
  }
  get beforeVault() {
    const g = this.context;
    return !!this.transit?.thrown && g.time < this.transit.t;
  }
  get progress() {
    const g = this.context;
    const tr = this.transit;
    return tr ? Math.max(0, Math.min(1, ((tr.heldAt ?? g.time) - tr.t) / tr.duration)) : 0;
  }
  noise(id: Passage) {
    const g = this.context;
    return id === 'rail' ? (g.cargo.carried ? caseImpact : g.player.quiet ? 1.8 : 4.25) : g.cargo.carried ? 2.8 : 0;
  }
  holdTunnel() {
    const g = this.context;
    const tr = this.transit;
    if (tr?.id !== 'tunnel' || this.progress >= tunnelCover.end) return;
    g.player.stop();
    tr.hold = true;
  }
  blocked(p: Point) {
    const g = this.context;
    const duty = g.watch;
    return !g.door10.inside && ((!g.patrolGuard.inside && dist(p, g.patrolGuard.pos) < 0.8) || !!(g.patrol.next && same(g.patrol.next, p)) ||
      (g.capture && !!duty && !duty.inside && dist(p, duty.pos) < .8));
  }
  exitFor(target: Point, item?: Item) {
    if (!this.waitingInside) return;
    const g = this.context;
    const { from, to } = this.transit!;
    // A fixture may occupy a solid tile. Compare the walks to usable
    // positions, including the distance still to crawl. Ties keep heading.
    const goals = item ? hall.tiles.filter(p => g.targets.near(item,p)) : [target];
    let best: Point | undefined, length = Infinity;
    for (const exit of [to,from]) {
      if (this.blocked(exit) || !g.routes.clear(exit)) continue;
      const crawl = dist(g.player.pos,exit);
      for (const goal of goals) {
        const path = g.routes.walkRoute(exit,goal);
        if (path && crawl + path.length < length) {
          length = crawl + path.length;
          best = exit;
        }
      }
    }
    return best;
  }
  exitTowards(target: Point, item?: Item) {
    const exit = this.exitFor(target,item);
    if (!exit) {
      const both = this.transit && [this.transit.from,this.transit.to].every(p => this.blocked(p));
      this.context.events.note(both ? 'Оба выхода заняты охраной' : 'Из лаза нет пути к цели', 'feedback');
      return false;
    }
    return this.leaveTunnel(exit === this.transit?.from);
  }
  leaveTunnel(back = false) {
    const g = this.context;
    const tr = this.transit;
    if (!tr || tr.heldAt === undefined) return false;
    if (this.blocked(back ? tr.from : tr.to)) {
      g.events.note('У выхода охранник. Можно выждать или развернуться', 'feedback', 'У выхода охранник');
      return false;
    }
    const progress = this.progress;
    if (back) [tr.from, tr.to] = [tr.to, tr.from];
    tr.t = g.time - tr.duration * (back ? 1 - progress : progress);
    tr.hold = false;
    tr.heldAt = undefined;
    g.player.headTo(tr.to);
    g.player.face(angle(tr.from, tr.to));
    g.events.clearMessage();
    return true;
  }
  cross(before: number) {
    const g = this.context;
    const tr = this.transit!;
    const { id, from, to } = tr;
    if (this.beforeVault || this.waitingInside) return;
    if (tr.thrown && before < tr.t && (this.blocked(to) || g.cargo.parcel.kind !== 'floor')) {
      this.transit = undefined;
      g.player.headTo();
      g.player.stop();
      g.events.note('Выход перекрыт. Кейс остался за перилами');
      return;
    }
    let t = this.progress;
    if (id === 'tunnel') {
      if (g.cargo.carried && !tr.scraped && t >= 0.17) {
        tr.scraped = true;
        g.events.play('scrape');
        g.events.noise(fixed.tunnel, this.noise(id));
      }
      // During a witnessed interception the player must choose to hide.
      const ambush = [g.patrolGuard.pursuit, g.watch?.pursuit].some(p => p?.tunnelExit && same(p.tunnelExit, to));
      if ((tr.hold && t >= 0.5) || (!ambush && t >= 0.68 && t < tunnelCover.end && this.blocked(to))) {
        t = Math.min(t, 0.8);
        tr.heldAt = tr.t + t * tr.duration;
        g.player.stop();
        if (!tr.hold) g.events.note('У выхода охранник. Рэн затаился');
      }
    }
    if (g.ventilation.changingFloor) {
      if (Math.floor(t * 12) > Math.floor(((before - tr.t) / tr.duration) * 12) && t > .1 && t < .95)
        g.events.play('step');
      if (t >= .5 && g.ventilation.inside === tr.up) {
        g.ventilation.changeLevel(!tr.up);
        g.door10.enterRoom(!!tr.up && id === 'duct');
        g.player.relocate(to);
      }
      if (t >= 1) {
        g.player.headTo(g.ventilation.inside && id === 'service' ? duct.landing : undefined);
        this.transit = undefined;
        g.events.play('step');
        if (id === 'duct' && tr.up) g.devices.releaseSteam();
        if (id === 'duct') g.events.record(tr.up ? 'Через лаз в приёмку' : 'Из приёмки в вентиляцию');
      }
      return;
    }
    g.player.relocate(advance(from, to, dist(from, to) * t * t * (3 - 2 * t)));
    if (t < 1) return;
    g.player.relocate(to);
    g.player.finishStep(to, !g.door10.inside);
    this.transit = undefined;
    g.events.play('step');
    if (id === 'rail' && g.events.noise(to, this.noise(id), g.door10.inside)) g.events.note('Охранник услышал приземление');
    if (id === 'rail' && g.cargo.canPickUp && g.cargo.parcel.kind === 'floor' && same(g.cargo.parcel.p, to)) {
      g.cargo.catchAfterJump();
      g.events.showEffect({ item: 'case', kind: 'use', p: to, q: to, t: g.time });
      g.events.play('coin');
    }
    if (id === 'tunnel' && g.cargo.carried) {
      g.events.play('scrape');
      g.events.noise(to, this.noise(id));
    }
  }

  begin(id: Passage) {
    const g = this.context;
    const to = this.exit(id, g.player.pos)!;
    if (this.blocked(to) && id === 'rail') {
      g.events.note('Выход перекрыт охранником');
      return false;
    }
    const thrown = id === 'rail' && g.cargo.carried;
    const loaded = g.cargo.carried;
    if (thrown) {
      g.cargo.throwAcross(to);
      g.events.record('Бросок К-17');
    }
    this.transit = {
      id,
      from: g.player.pos,
      to,
      thrown,
      t: g.time + (thrown ? 1.45 : 0),
      duration: id === 'rail' ? 0.82 : loaded ? 3.2 : 1.55,
    };
    g.player.headTo(to);
    g.player.face(angle(g.player.pos, to));
    g.events.play('step');
    g.player.select();
    g.events.record(names[id]);
    return true;
  }

  beginClimb(crossing: Crossing) { this.transit = crossing; }
  cancelVaultJump() {
    if (this.beforeVault) this.transit = undefined;
  }
}
