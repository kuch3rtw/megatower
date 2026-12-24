import type { PlayerCommands, ReceivingDoorCommands, VentilationCommands, VentilationView } from '../ports';
import { fixed, pi, receivingDoor, relay, type Point } from '../world';

type Practice = 'bay' | 'descent' | 'vent';
type PracticeContext = {
  readonly started: boolean;
  start(): void;
  readonly player: Pick<PlayerCommands, 'relocate' | 'face'> & { startAt(pos: Point): void };
  readonly door10: Pick<ReceivingDoorCommands, 'enterRoom' | 'collectPass'>;
  readonly ventilation: Pick<VentilationView, 'ductEnabled'> & Pick<VentilationCommands, 'changeLevel'>;
  readonly props: { clearHatch(): void };
  readonly patrolGuard: { pauseFor(duration: number): void };
  readonly watch?: { startInside(): void };
};

export function startPractice(g: PracticeContext, practice: Practice) {
  if (g.started || !g.watch || (practice === 'vent' && !g.ventilation.ductEnabled)) return;
  g.start();
  switch (practice) {
    case 'bay':
      g.door10.enterRoom(true);
      g.door10.collectPass();
      g.player.relocate(receivingDoor.room);
      g.player.face(pi);
      break;
    case 'descent':
      g.player.startAt(fixed.service);
      g.player.face(-pi / 2);
      g.props.clearHatch();
      break;
    case 'vent':
      g.ventilation.changeLevel(true);
      g.player.relocate(relay.exit);
      g.player.face(pi);
      g.props.clearHatch();
      break;
  }
  g.patrolGuard.pauseFor(0);
  g.watch.startInside();
}
