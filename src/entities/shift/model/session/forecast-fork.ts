import type { Mod } from '../world';
import type { SessionSetup } from './setup';

// Only persistent simulation state participates. Fresh sessions have no transit,
// theft request or queued interaction. Delayed noises and guard tasks must survive.
export const forecastParticipants = [
  'patrolGuard', 'patrol', 'hatch', 'radio', 'vision', 'aim',
  'player', 'equipment', 'cargo', 'bay', 'vault', 'door10',
  'security', 'devices', 'ventilation', 'props', 'lift', 'events',
] as const;

type Participant = typeof forecastParticipants[number];
type Restorable<T> = { restoreForForecast(source: T): void };
type Forkable<T extends Record<Participant, unknown> & { watch?: unknown }> = {
  readonly [K in Participant]: Restorable<T[K]>;
} & {
  readonly loadout: readonly Mod[];
  readonly armored: boolean;
  readonly receiving: boolean;
  readonly delivery: boolean;
  readonly capture: boolean;
  readonly linked: boolean;
  readonly watch?: Restorable<NonNullable<T['watch']>>;
  restoreProgress(source: T): void;
};

export function forkSession<T extends Forkable<T>>(
  source: T, Session: new (loadout: Mod[], armored: boolean, setup: SessionSetup) => T,
): T {
  const future = new Session([...source.loadout], source.armored, {
    receiving: source.receiving, staffed: !!source.watch, cargoInBay: source.delivery,
    capture: source.capture, radio: source.linked,
  });
  future.restoreProgress(source);
  if (source.watch && future.watch) future.watch.restoreForForecast(source.watch);
  for (const key of forecastParticipants) future[key].restoreForForecast(source[key]);
  return future;
}
