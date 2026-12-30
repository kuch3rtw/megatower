import { forkSession } from './session/forecast-fork';
import { LadderTravel } from './systems/ladder-travel';
import { VentDevices } from './systems/vent-devices';
import { GuardRadio } from './systems/guard-radio';
import { PursuitMovement } from './systems/pursuit-movement';
import { GuardCapture } from './systems/guard-capture';
import { HatchSearch } from './systems/hatch-search';
import { PatrolTasks } from './systems/patrol-tasks';
import { GuardRoutes } from './systems/guard-routes';
import { PendingOrders } from './systems/pending-orders';
import { GuardResponse } from './systems/guard-response';
import { GuardAim } from './systems/guard-aim';
import { Locker } from './systems/locker';
import { PlayerSteps } from './systems/player-steps';
import { PlayerRoutes } from './systems/player-routes';
import { VaultReader } from './systems/vault-reader';
import { RoomTransfer } from './systems/room-transfer';
import { ReceivingDoor } from './systems/receiving-door';
import { PassTheft } from './systems/pass-theft';
import type { Guard, PatrolGuard } from './guard';
import { ReceivingWatch } from './receiving-watch';
import type { Mod } from './world';
import { SessionLifecycle } from './session/lifecycle';
import { createRoster, initializeMission, type SessionSetup } from './session/setup';
import { startPractice } from './session/practice';
import { advanceGuards } from './session/guards';
import { simulate } from './session/simulation';
import { PlayerMovement } from './systems/player-movement';
import { Cargo } from './systems/cargo';
import { WarehousePatrol } from './systems/warehouse-patrol';
import { PursuitSystem } from './systems/pursuit-system';
import { GuardPerception } from './systems/guard-perception';
import { ReceivingStation } from './systems/receiving-station';
import { VaultAccess } from './systems/vault-access';
import { SecurityCircuit } from './systems/security-circuit';
import { Ventilation } from './systems/ventilation';
import { PassageTraversal } from './systems/passage-traversal';
import { Equipment } from './systems/equipment';
import { MissionEvents } from './systems/mission-events';
import { WarehouseProps } from './systems/warehouse-props';
import { ControlZone } from './systems/control-zone';
import { ItemTargets } from './systems/item-targets';
import { itemOrders } from './systems/item-actions';
import { createCommands } from './systems/item-commands';
import { ItemRoute } from './systems/item-route';
import { ItemUse } from './systems/item-use';
import { Lift } from './systems/lift';

export * from './world';
export { ReceivingWatch };

function createItemActions(g: Game) {
  return itemOrders(g, createCommands(g), new ItemRoute(g), new ItemUse(g), g.orders);
}

export class Game extends SessionLifecycle {
  readonly player: PlayerMovement = new PlayerMovement(this);
  readonly cargo: Cargo = new Cargo(this);
  readonly guardRoutes: GuardRoutes = new GuardRoutes(this);
  readonly hatch: HatchSearch = new HatchSearch(this);
  readonly radio: GuardRadio = new GuardRadio(this);
  readonly devices: VentDevices = new VentDevices(this);
  readonly ladders: LadderTravel = new LadderTravel(this);
  readonly patrol: WarehousePatrol = new WarehousePatrol(this, new PatrolTasks(this));
  readonly chase: PursuitSystem = new PursuitSystem(this, new PursuitMovement(this), new GuardCapture(this));
  readonly vision: GuardPerception = new GuardPerception(this);
  readonly bay: ReceivingStation = new ReceivingStation(this);
  readonly vault: VaultAccess = new VaultAccess(this);
  readonly security: SecurityCircuit = new SecurityCircuit(this);
  readonly ventilation: Ventilation = new Ventilation(this);
  readonly passages: PassageTraversal = new PassageTraversal(this);
  readonly equipment: Equipment = new Equipment(this);
  readonly events: MissionEvents = new MissionEvents(this);
  readonly props: WarehouseProps = new WarehouseProps(this);
  readonly zone: ControlZone = new ControlZone(this);
  readonly targets: ItemTargets = new ItemTargets(this);
  readonly lift: Lift = new Lift(this);
  readonly door10: ReceivingDoor = new ReceivingDoor(this);
  readonly transfer: RoomTransfer = new RoomTransfer(this);
  readonly reader: VaultReader = new VaultReader(this);
  readonly orders = new PendingOrders(this);
  readonly routes: PlayerRoutes = new PlayerRoutes(this);
  readonly steps: PlayerSteps = new PlayerSteps(this);
  readonly locker: Locker = new Locker(this);
  readonly aim: GuardAim = new GuardAim(this);
  readonly response: GuardResponse = new GuardResponse(this);
  readonly patrolGuard: PatrolGuard;
  readonly capture: boolean;
  readonly linked: boolean;
  readonly receiving: boolean;
  readonly delivery: boolean;
  readonly watch?: ReceivingWatch;
  readonly guards: readonly Guard[];
  readonly theft: PassTheft = new PassTheft(this);
  // Forecast sessions never enqueue actions. Bind the commands only on demand.
  #actions?: ReturnType<typeof createItemActions>;
  get actions() {
    return this.#actions ??= createItemActions(this);
  }

  constructor(
    public loadout: Mod[] = [],
    public armored = false,
    setup: SessionSetup = {},
  ) {
    super();
    const roster = createRoster(setup);
    this.receiving = roster.receiving;
    this.delivery = !!setup.cargoInBay;
    this.capture = roster.capture;
    this.linked = roster.linked;
    this.patrolGuard = roster.patrolGuard;
    this.watch = roster.watch;
    this.guards = this.watch ? [this.patrolGuard, this.watch] : [this.patrolGuard];
    initializeMission(this);
  }

  get canToggleQuiet() {
    return !this.locked && !this.ventilation.changingFloor && !this.devices.cutting && !this.player.hidden;
  }

  startBayPractice() { startPractice(this, 'bay'); }
  startDescentPractice() { startPractice(this, 'descent'); }
  startVentPractice() { startPractice(this, 'vent'); }

  forkForForecast(): Game { return forkSession<Game>(this, Game); }

  protected simulate(before: number, dt: number) { simulate(this, before, dt, advanceGuards); }
}
