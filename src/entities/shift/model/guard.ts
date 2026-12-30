import type {
  EquipmentView, EventsView, HatchView, PassagesView, PatrolCommands, PatrolView, PlayerView,
  ReaderView, ReceivingDoorView, VaultView, VentilationView, VisionView, WarehousePropsView,
} from './ports';
import { PursuitActor, type Pursuit } from './pursuit-actor';
export type { Pursuit } from './pursuit-actor';
import type { Point } from './world';

export type GuardView = Readonly<Pick<Guard,
  'pos' | 'inside' | 'wait' | 'heading' | 'heardAt' | 'route' | 'stop' | 'visible' | 'suspicion' | 'crossing' |
  'canReachPass' | 'inSector' | 'sees' | 'rangeFor' | 'spreadFor' | 'recognitionTime'
>> & { readonly pursuit?: Readonly<Pursuit> };

export type GuardCommands = Pick<Guard,
  'turn' | 'pauseFor' | 'countDown' | 'walkTo' | 'sweep' | 'face' | 'nextStop' |
  'identify' | 'loseSight' | 'resetSuspicion' | 'hear' | 'observeDeparture' |
  'startPursuit' | 'trackSighting' | 'countLostTime' | 'reactToSighting' | 'searchFor' |
  'holdContact' | 'returnThroughDoor' | 'beginCrossing' | 'advanceCrossing' |
  'planPursuitStep' | 'advancePursuit' | 'endPursuit'
>;

export type GuardHandle = GuardView & GuardCommands;
export type GuardObservation = ReturnType<Guard['observe']>;

type Assignment = { patrol: Pick<PatrolView, 'busy' | 'mode'> };
type Search = Assignment & { hatch: Pick<HatchView, 'checkingHatch' | 'searchingBelow'> };
type Sight = Assignment & { props: Pick<WarehousePropsView, 'power'>; watch?: { readonly talking: boolean } };
type Visibility = { vision: Pick<VisionView, 'line' | 'visibleTo'> };
export type Recognition = Sight & {
  door10: Pick<ReceivingDoorView, 'inside'>;
  ventilation: Pick<VentilationView, 'changingFloor' | 'inside'>;
  player: Pick<PlayerView, 'pos' | 'quiet'>;
};
export type PassReach = {
  door10: Pick<ReceivingDoorView, 'inside' | 'progress'>;
  vision: Pick<VisionView, 'reach'>;
};
export type Observation = Search & Recognition & Visibility & PassReach & {
  equipment: Pick<EquipmentView, 'cloakLeft'>;
  passages: Pick<PassagesView, 'exposedAtTunnel' | 'transit'>;
  player: Pick<PlayerView, 'hidden'>;
  hatch: Pick<HatchView, 'inBeam'>;
};
type Listener = Assignment & {
  events: Pick<EventsView, 'soundBlocked'>;
  readonly time: number;
};
export type Hearing = Listener & { patrol: Pick<PatrolCommands, 'assign'> };
type Badge = { vault: Pick<VaultView, 'doorLocked' | 'guardHasCard'> };
type BadgeLift = { reader: Pick<ReaderView, 'cardCheck'> };

// A guard owns its senses and chase state. Routes, tasks and equipment belong
// to the assignment. Both simulation and rendering read this same field of view.
export class Guard extends PursuitActor {
  crossing = 0;
  suspicion = 0;
  visible = false;
  heardAt = -Infinity;
  sound?: Point;

  resetSuspicion() { this.suspicion = 0; }
  identify() { this.suspicion = 1; }
  loseSight() { this.visible = false; }

  observeDeparture(fromBay: boolean) {
    if (this.inside === fromBay && this.pursuit && this.visible) this.pursuit.through = true;
    this.resetSuspicion();
  }

  override restoreForForecast(source: this) {
    super.restoreForForecast(source);
    this.crossing = source.crossing;
    this.suspicion = source.suspicion;
    this.visible = source.visible;
    this.heardAt = source.heardAt;
    this.sound = source.sound;
  }

  copy() {
    return Object.assign(Object.create(Object.getPrototypeOf(this)), this, {
      pursuit: this.pursuit && { ...this.pursuit },
    }) as this;
  }

  rangeFor(g: Sight) {
    const lit = g.props.power;
    if (this.pursuit && lit) return 6.6;
    if (g.watch?.talking) return 2.45;
    if (this.reporting(g)) return 1.15;
    if (!lit) return 3.2;
    if (this.aiming(g)) return 6.6;
    return this.occupied(g) ? 2.45 : 5.25;
  }

  get scanning() { return false; }
  badge(_g: Badge): '09' | '10' | undefined { return undefined; }
  badgeLift(_g: BadgeLift) { return Number(this.scanning); }

  protected occupied(_g: Assignment) { return this.scanning; }
  protected searchingBelow(_g: Search) { return false; }
  protected reporting(_g: Assignment) { return false; }
  aiming(_g: Assignment) { return false; }
  drawsSector(g: Search) {
    return !this.crossing && !this.pursuit?.crossing && !this.searchingBelow(g);
  }

  spreadFor(g: Sight) {
    return !g.props.power ? .39 : this.occupied(g) ? .48 : .78;
  }

  private facing(p: Point, halfAngle: number) {
    return Math.cos(Math.atan2(p.x - this.pos.x, p.y - this.pos.y) - this.heading) >= Math.cos(halfAngle);
  }

  line(g: Visibility, p: Point, sight = true, ignore?: Point) {
    return g.vision.line(this, p, sight, ignore);
  }

  sees(g: Visibility, p: Point, sight = true, ignore?: Point) {
    return g.vision.visibleTo(this, p, sight, ignore);
  }

  inSector(g: Sight, p: Point) {
    return Math.hypot(p.x - this.pos.x, p.y - this.pos.y) <= this.rangeFor(g) &&
      this.facing(p, this.spreadFor(g));
  }

  hear(g: Listener, p: Point, radius: number, inside: boolean) {
    if (this.inside !== inside || this.crossing || this.pursuit || this.aiming(g) || this.reporting(g)) return false;
    const d = Math.hypot(p.x - this.pos.x, p.y - this.pos.y);
    if (d > radius || (d > radius * .42 && g.events.soundBlocked(this, p))) return false;
    this.heardAt = g.time;
    this.sound = p;
    return true;
  }

  canReachPass(g: PassReach, p: Point, reach = 1.45) {
    const d = Math.hypot(p.x - this.pos.x, p.y - this.pos.y);
    return this.inside === g.door10.inside && g.door10.progress === 1 && !this.crossing && !this.pursuit &&
      !this.scanning && d >= .57 && d <= reach &&
      Math.cos(Math.atan2(p.x - this.pos.x, p.y - this.pos.y) - this.heading) <= -.65 &&
      g.vision.reach(this, p);
  }

  recognitionTime(g: Recognition) {
    return this.recognitionDelay(g, this.inside === g.door10.inside && !g.ventilation.inside);
  }

  protected recognitionDelay(g: Sight & Pick<Recognition,'player'>, sameLevel:boolean) {
    const direct = sameLevel &&
      Math.hypot(g.player.pos.x - this.pos.x, g.player.pos.y - this.pos.y) <= 1 && this.facing(g.player.pos, this.spreadFor(g)/2);
    return (g.player.quiet ? .61 : .36) * (direct ? .5 : 1);
  }

  observe(g: Observation, dt: number) {
    const searching = this.searchingBelow(g);
    const exposed = this.inside === g.door10.inside && !this.crossing && !this.pursuit?.crossing &&
      g.door10.progress === 1 && !g.player.hidden && !g.equipment.cloakLeft;
    const sameFloor = exposed && !searching && !g.ventilation.inside &&
      (!g.passages.transit || g.passages.transit.id === 'rail' || g.passages.exposedAtTunnel);
    return this.detect(dt, g.player.pos, sameFloor, () => g.vision.reach(this, g.player.pos),
      searching ? exposed && g.hatch.inBeam : sameFloor && this.sees(g, g.player.pos),
      this.aiming(g), () => this.recognitionTime(g));
  }

  protected detect(dt:number, player:Point, sameFloor:boolean, reach:()=>boolean,
    visible:boolean, aiming:boolean, delay:()=>number) {
    const distance = Math.hypot(player.x - this.pos.x, player.y - this.pos.y);
    const contact = sameFloor && distance < .57 && reach();
    this.visible = visible;
    if (!this.pursuit && !aiming) {
      const rate = this.visible ? 1 / delay() : -.82;
      this.suspicion = Math.min(1, Math.max(0, this.suspicion + dt * rate));
    }
    const identified = contact || this.suspicion >= 1 || (sameFloor && this.visible && distance < .75);
    return { contact, identified, distance, visible: this.visible };
  }
}

// The warehouse assignment includes the hatch, the reporting desk and the
// legacy ranged response. A guard on a normal route needs none of these.
export class PatrolGuard extends Guard {
  badge(g: Badge) {
    return g.vault.guardHasCard && !g.vault.doorLocked ? '09' as const : undefined;
  }
  badgeLift(g: BadgeLift) { return g.reader.cardCheck; }
  hear(g: Hearing, p: Point, radius: number, inside: boolean) {
    if (g.patrol.mode === 'repair' || g.patrol.mode === 'recover' || g.patrol.mode === 'returnCase') return false;
    if (!super.hear(g, p, radius, inside)) return false;
    g.patrol.assign('investigate', p);
    this.sound = undefined;
    return true;
  }
  protected occupied(g: Assignment) { return !this.pursuit && g.patrol.busy; }
  protected reporting(g: Assignment) { return g.patrol.mode === 'report'; }
  protected searchingBelow(g: Search) { return g.hatch.searchingBelow; }
  aiming(g: Assignment) { return g.patrol.mode === 'aim'; }
  drawsSector(g: Search) { return !g.hatch.checkingHatch && super.drawsSector(g); }

  recognitionTime(g: Recognition) {
    if (g.patrol.mode === 'sweep' && !g.ventilation.changingFloor) return g.player.quiet ? 1.06 : .85;
    return super.recognitionTime(g);
  }
}
