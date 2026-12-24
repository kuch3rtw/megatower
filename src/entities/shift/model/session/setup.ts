import { PatrolGuard } from '../guard';
import { warehouseRoute } from '../patrol';
import { ReceivingWatch, talkDuration } from '../receiving-watch';
import { angle, entrance, rackHeading, receivingCase, type Point } from '../world';

export interface SessionSetup {
  receiving?: boolean;
  staffed?: boolean;
  cargoInBay?: boolean;
  capture?: boolean;
  radio?: boolean;
}

export function createRoster(setup: SessionSetup) {
  const receiving = setup.receiving ?? true;
  const staffed = receiving && (setup.staffed ?? true);
  const capture = staffed && (setup.capture ?? true);
  const linked = capture && (setup.radio ?? true);
  const patrolGuard = new PatrolGuard(entrance.p, rackHeading, entrance.wait, warehouseRoute);
  const watch = staffed ? new ReceivingWatch() : undefined;
  if (watch) {
    patrolGuard.face(angle(patrolGuard.pos, watch.pos));
    patrolGuard.pauseFor(talkDuration);
  }
  return { receiving, capture, linked, patrolGuard, watch };
}

type InitialState = {
  readonly armored: boolean;
  readonly delivery: boolean;
  readonly equipment: { equipArmor(armored: boolean): void };
  readonly security: { disableCircuit(): void };
  readonly cargo: { placeInBay(p: Point): void };
};

export function initializeMission(session: InitialState) {
  session.equipment.equipArmor(session.armored);
  if (session.delivery) {
    session.security.disableCircuit();
    session.cargo.placeInBay(receivingCase);
  }
}
