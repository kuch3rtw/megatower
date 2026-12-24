import type { GuardView } from './guard';
import type {
  EquipmentView, HatchView, PatrolView, SecurityView, StationView, VaultView, WarehousePropsView,
  ZoneView,
} from './ports';
import { dist, fixed, same } from './world';

type Status = {
  readonly hatch: Pick<HatchView, 'approachingHatch' | 'checkingHatch' | 'inBeam'>;
  readonly patrolGuard: GuardView;
  readonly watch?: { readonly talking: boolean };
  readonly security: Pick<SecurityView, 'alarm' | 'dispatchAlert' | 'title'>;
  readonly patrol: Pick<PatrolView, 'checkingRack' | 'mode' | 'target'>;
  readonly vault: Pick<VaultView, 'doorLocked'>;
  readonly zone: Pick<ZoneView, 'warehouse'>;
  readonly bay: Pick<StationView, 'divertingPatrol'>;
  readonly equipment: Pick<EquipmentView, 'cloakLeft'>;
  readonly props: Pick<WarehousePropsView, 'cart'>;
};

export function patrolStatus(g: Status, advice = true) {
  if (g.patrolGuard.pursuit) return g.patrolGuard.pursuit.lost ? 'Проверяет след' : 'Преследует Рэна';
  if (g.watch?.talking) return 'Разговаривают';
  if (g.security.alarm && g.patrol.mode !== 'aim') return g.security.title + ' · Лифт заблокирован';
  if (g.hatch.checkingHatch) return g.vault.doorLocked ? 'Снова проверяет люк' : advice ? 'Нашёл люк. Уйди от лестницы' : 'Нашёл люк';
  if (g.patrol.mode === 'sweep') return g.hatch.inBeam ? advice ? 'Уйди от лестницы к кабелю' : 'Рэн в луче фонаря' : 'Проверяет лаз фонарём';
  if (g.hatch.approachingHatch && !g.zone.warehouse) return 'Идёт к люку';
  if (g.patrol.checkingRack) return 'Проверяет стеллаж';
  if (g.patrol.mode === 'recover') return g.patrolGuard.wait ? 'Поднимает К-17' : 'Заметил К-17';
  if (g.patrol.mode === 'returnCase') return 'Возвращает К-17';
  if (g.patrol.mode === 'checkExit') return g.patrolGuard.wait ? 'Ждёт у выхода из лаза' : 'Обходит стеллаж';
  if (g.patrol.mode === 'checkDoor') return g.patrolGuard.wait ? 'Осматривает хранилище' : 'Заметил открытую дверь';
  if (g.patrol.mode === 'seal') return 'Закрывает дверь';
  if (g.patrol.mode === 'aim') return 'На прицеле';
  if (g.patrol.mode === 'report') return 'Докладывает по рации';
  if (g.patrol.mode === 'search') return 'Проверяет место шума';
  if (g.bay.divertingPatrol) return g.patrol.mode === 'inspect' ? 'Проверяет отгрузку' : 'Идёт к лифту за грузом';
  if (g.patrol.mode === 'inspect') return 'Осматривает платформу';
  if (g.patrol.mode === 'investigate' && g.equipment.cloakLeft) return 'Ищет Рэна';
  if (g.patrol.mode === 'investigate')
    return same(g.patrol.target, g.props.cart) ? 'Идёт к платформе' : 'Идёт на звук';
  if (g.patrol.mode === 'intercept')
    return g.patrolGuard.wait > 0
      ? g.security.dispatchAlert
        ? 'Получил сигнал К-17'
        : 'Заметил пропажу'
      : 'Спешит к лифту';
  if (g.patrol.mode === 'watchLift') return 'Охраняет лифт';
  if (g.patrol.mode === 'repair')
    return dist(g.patrolGuard.pos, fixed.light) <= 1.01 ? 'Включает свет' : 'Идёт к щитку';
  return g.patrolGuard.wait > 0 ? (g.patrolGuard.stop.title ?? 'Патрулирует') : 'Патрулирует';
}
