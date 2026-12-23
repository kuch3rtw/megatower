import type { Game, Machine } from './game';
import type { Guard } from './guard';

export function guardSignal(g: Game, guard: Guard) {
  const chase = guard.pursuit;
  if (chase && !chase.home) {
    if (chase.grip > 0) return 'grip';
    if (!chase.lost) return 'chase';
    return chase.coverDoor ? 'cover' : 'search';
  }
  if (guard === g.patrolGuard && g.mode === 'aim') return 'chase';
  if (guard.suspicion > 0) return 'suspicion';
  if (guard === g.patrolGuard && !chase) {
    if (g.onRadio) return 'radio';
    if (g.mode !== 'patrol') return g.alarm ? 'chase' : 'search';
  }
}

export function diagnosticLabel(g: Game) {
  if (!g.diagnosticSeconds) return '';
  const system = g.parcel.kind === 'home' ? 'Лазеры' : 'Проверка';
  return system + ' · ' + g.diagnosticSeconds + ' с';
}

export type ResponseTarget = '09' | '10' | 'ren' | 'cabinet' | 'light' | 'radio' | 'cart' | 'barrel' | 'locker' | Machine;
export type ObjectResponse = {
  target: ResponseTarget;
  state: 'accepted' | 'denied' | 'blocked';
  caption: string;
  time: number;
  inside: boolean;
};

export function readerState(g: Game, id: '09' | '10') {
  if (id === '09') {
    if (g.doorLocked) return 'locked';
    if (g.vaultOccupied) return 'blocked';
    if (g.open) return 'open';
    if (g.cardCheck) return 'scanning';
    return g.hasCard ? 'ready' : 'locked';
  }
  if (!g.inReceiving && !g.canEnterReceiving) return g.watch?.scanning ? 'scanning' : 'locked';
  if (g.receivingBlocker) return 'blocked';
  if (g.inReceiving && g.thresholdWatched) return 'watched';
  return 'ready';
}
