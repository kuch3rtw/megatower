// Compiled by tsconfig.test.json only. An unused @ts-expect-error fails the build of the test suite.
import type { GuardHandle } from '../../../src/entities/shift/model/guard';
import type { EventsView, PassagesView, PlayerView, StationView } from '../../../src/entities/shift/model/ports';
import type { Locker } from '../../../src/entities/shift/model/systems/locker';
import type { SessionSystem } from '../../../src/entities/shift/model/systems/mission-system';

declare const player: PlayerView;
declare const station: StationView;
declare const passages: PassagesView;
declare const guard: GuardHandle;
declare const events: EventsView;
declare const locker: ConstructorParameters<typeof Locker>[0];

// @ts-expect-error The reader cannot replace the route.
player.route = [];
// @ts-expect-error Aliasing a collection cannot give a reader write access.
player.route.shift();
// @ts-expect-error A shared tile cannot be moved in place.
player.pos.x++;
// @ts-expect-error Item selection is an explicit command.
player.select();
// @ts-expect-error Only the station changes cabinet state.
station.cabinet.collecting = false;
// @ts-expect-error Only the crossing owner updates the timer.
passages.transit!.t++;
// @ts-expect-error Pursuit progress belongs to the actor.
guard.pursuit!.grip = 0;
// @ts-expect-error Consumers cannot modify the event log.
events.used.add('entry');
// @ts-expect-error Locker has no access to path planning.
locker.player.go(player.pos);

type Example = typeof SessionSystem<{ neighbour: { counter: number } }>;
declare const injected: ConstructorParameters<Example>[0];
// @ts-expect-error An inline mutable dependency is also protected by the system base.
injected.neighbour.counter++;
