import type { GuardView } from './guard';
import type { CargoView, PatrolView, ReaderView, ReceivingDoorView, SecurityView, VaultView } from './ports';

type GuardSignalState = {
  readonly patrol: Pick<PatrolView, 'mode' | 'onRadio'>;
  readonly patrolGuard: GuardView;
  readonly security: Pick<SecurityView, 'alarm'>;
};

export function guardSignal(g: GuardSignalState, guard: GuardView) {
  const chase = guard.pursuit;
  if (chase && !chase.home) {
    if (chase.grip > 0) return 'grip';
    if (!chase.lost) return 'chase';
    return chase.coverDoor ? 'cover' : 'search';
  }
  if (guard === g.patrolGuard && g.patrol.mode === 'aim') return 'chase';
  if (guard.suspicion > 0) return 'suspicion';
  if (guard === g.patrolGuard && !chase) {
    if (g.patrol.onRadio) return 'radio';
    if (g.patrol.mode !== 'patrol') return g.security.alarm ? 'chase' : 'search';
  }
}

type DiagnosticLabelState = {
  readonly cargo: Pick<CargoView, 'parcel'>;
  readonly security: Pick<SecurityView, 'diagnosticSeconds'>;
};

export function diagnosticLabel(g: DiagnosticLabelState) {
  if (!g.security.diagnosticSeconds) return '';
  const system = g.cargo.parcel.kind === 'home' ? 'Лазеры' : 'Проверка';
  return system + ' · ' + g.security.diagnosticSeconds + ' с';
}

type ReaderStateState = {
  readonly door10: Pick<ReceivingDoorView, 'canEnterReceiving' | 'inside' | 'receivingBlocker' | 'thresholdWatched'>;
  readonly reader: Pick<ReaderView, 'cardCheck'>;
  readonly vault: Pick<VaultView, 'doorLocked' | 'hasCard' | 'open' | 'vaultOccupied'>;
  readonly watch?: { readonly scanning: boolean };
};

export function readerState(g: ReaderStateState, id: '09' | '10') {
  if (id === '09') {
    if (g.vault.doorLocked) return 'locked';
    if (g.vault.vaultOccupied) return 'blocked';
    if (g.vault.open) return 'open';
    if (g.reader.cardCheck) return 'scanning';
    return g.vault.hasCard ? 'ready' : 'locked';
  }
  if (!g.door10.inside && !g.door10.canEnterReceiving) return g.watch?.scanning ? 'scanning' : 'locked';
  if (g.door10.receivingBlocker) return 'blocked';
  if (g.door10.inside && g.door10.thresholdWatched) return 'watched';
  return 'ready';
}
