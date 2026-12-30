import { pursue } from '../guard-actions';
import type { GuardHandle } from '../guard';
import type {
  EquipmentCommands, EquipmentView, EventsCommands, PassagesView, PatrolCommands, PlayerView,
  RadioCommands, ReceivingDoorView, VentilationView, VisionCommands,
} from '../ports';
import { type Outcome, Point, dist, round, gear, tunnelCover, receivingDoor, reactionTime, gripTime } from '../world';
import { SessionSystem } from './mission-system';

type Observer = Pick<GuardHandle, 'inside' | 'pos' | 'pursuit' | 'observeDeparture' | 'loseSight'>;

type Dependencies = {
  readonly capture: boolean;
  readonly linked: boolean;
  readonly outcome: Outcome;
  readonly patrolGuard: Observer;
  readonly watch?: Observer;
  readonly door10: Pick<ReceivingDoorView, 'inside'>;
  readonly equipment: Pick<EquipmentView, 'chanceReady'> & Pick<EquipmentCommands, 'useChance'>;
  readonly events: Pick<EventsCommands, 'clearMessage' | 'note' | 'play' | 'record'>;
  readonly passages: Pick<PassagesView, 'progress' | 'transit'>;
  readonly patrol: Pick<PatrolCommands, 'assign' | 'clearWaypoint' | 'resume' | 'track'>;
  readonly player: Pick<PlayerView, 'pos'>;
  readonly radio: Pick<RadioCommands, 'notifyPartner'>;
  readonly ventilation: Pick<VentilationView, 'changingFloor' | 'inside'>;
  readonly vision: Pick<VisionCommands, 'recordSighting'>;
};
type Movement = {
  cross(owner: GuardHandle, dt: number): void;
  move(owner: GuardHandle, goal: Point, visible: boolean, urgent: boolean, dt: number): boolean;
};
type Capture = { tryGrab(owner: GuardHandle, visible: boolean, dt: number): boolean };

export class PursuitSystem extends SessionSystem<Dependencies> {
  readonly #movement: Movement;
  readonly #capture: Capture;
  constructor(context: Dependencies, movement: Movement, capture: Capture) {
    super(context);
    this.#movement = movement;
    this.#capture = capture;
  }

  onRoomChange(fromBay: boolean) {
    const g = this.context;
    if (g.linked && g.watch) {
      // Only a pursuer who saw the actual crossing knows which way Ren went.
      g.patrolGuard.observeDeparture(fromBay);
      g.watch.observeDeparture(fromBay);
      g.watch.loseSight();
    }
    g.patrolGuard.loseSight();
  }

  get incoming() {
    const g = this.context;
    return !!(g.patrolGuard.pursuit?.through && !g.patrolGuard.pursuit.home && g.patrolGuard.inside !== g.door10.inside) ||
      !!(g.watch?.pursuit?.through && g.watch.inside !== g.door10.inside);
  }
  get local() {
    const g = this.context;
    const patrol = !g.ventilation.inside && !g.ventilation.changingFloor && g.patrolGuard.inside === g.door10.inside &&
      !g.patrolGuard.pursuit?.home ? g.patrolGuard.pursuit : undefined;
    const duty = g.watch?.inside === g.door10.inside && !g.ventilation.inside ? g.watch.pursuit : undefined;
    if (!patrol || !duty) return patrol ?? duty;
    if (!!patrol.lost !== !!duty.lost) return patrol.lost ? duty : patrol;
    return dist(g.patrolGuard.pos, g.player.pos) < dist(g.watch!.pos, g.player.pos) ? patrol : duty;
  }
  get distance() {
    const g = this.context;
    return dist(this.local === g.patrolGuard.pursuit ? g.patrolGuard.pos : g.watch!.pos, g.player.pos);
  }
  get detained() {
    const g = this.context;
    return g.outcome === 'lost' && g.capture && ((g.patrolGuard.pursuit?.grip ?? 0) >= gripTime || (g.watch?.pursuit?.grip ?? 0) >= gripTime);
  }
  // Called only after identification, or while checking a previous sighting.
  // Never query Ren's current tile for navigation without live contact.
  follow(owner: GuardHandle, dt: number, contact: boolean) {
    const g = this.context;
    const duty = owner === g.watch;
    const { inside: bay } = owner;
    if (owner.pursuit?.crossing) {
      this.#movement.cross(owner, dt);
      return;
    }
    const chase = owner.pursuit ?? this.start(owner);
    if (!chase) return;
    pursue(owner, g.player.pos, contact, dt, {
      exit: g.passages.transit?.id === 'tunnel' && g.passages.progress <= tunnelCover.start
        ? g.passages.transit.to : undefined,
      door: bay ? receivingDoor.room : receivingDoor.hall,
      track: goal => { if (!duty) g.patrol.track(goal); },
      capture: visible => this.#capture.tryGrab(owner, visible, dt),
      cross: () => this.#movement.cross(owner, dt),
      move: (goal, visible, urgent) => this.#movement.move(owner, goal, visible, urgent, dt),
      finish: () => {
        if (bay && !duty) {
          owner.returnThroughDoor();
        } else owner.endPursuit();
        if (!duty && !bay) g.patrol.resume();
        if (!this.local && !this.incoming && g.door10.inside === bay && !g.ventilation.inside)
          g.events.note('Ты оторвался. Можно продолжать', 'feedback', 'Ты оторвался');
      }
    });
  }

  private start(owner: GuardHandle) {
    const g = this.context;
    const duty = owner === g.watch;
    if (g.equipment.chanceReady) {
      g.equipment.useChance();
      g.events.record(gear.chance);
      g.events.play('vent');
      owner.resetSuspicion();
      owner.loseSight();
      return;
    }
    g.vision.recordSighting();
    g.events.play('alarm');
    g.events.clearMessage();
    const chase = owner.startPursuit(round(g.player.pos), reactionTime);
    g.radio.notifyPartner(duty, owner.inside, chase.last);
    if (!duty) {
      g.patrol.assign('pursue', chase.last);
      g.patrol.clearWaypoint();
    }
    return chase;
  }
}
