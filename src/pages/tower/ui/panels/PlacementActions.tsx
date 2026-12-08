import { memo } from 'react';
import { catalog, groupRooms, roomLimit, sameCell, type Cell, type Game } from '../../../../entities/tower';
import type { placementSpec, selectedPlacement } from '../../model/placement';
import type { PlacementOrder } from '../../model/types';
import styles from '../tower.module.less';

type Props = {
    activeShop: NonNullable<ReturnType<typeof placementSpec>>;
    game: Game;
    order: PlacementOrder | null;
    placement: ReturnType<typeof selectedPlacement>;
    onCancel: () => void;
    onConfirm: () => void;
};

function placementHint(game: Game, order: PlacementOrder | null) {
    if (order?.type === 'generator') return 'Выбери свободную клетку для генераторной 1×1';
    if (order?.type === 'expand') return 'Выбери участок на границе квартала';
    if (order?.type === 'move') return 'Выбери свободную клетку для переноса';
    if (!game.shops.length && !game.corridors?.length) return 'Коснись выделенной стартовой клетки';
    if (order?.type === 'corridor') return 'Выбери клетку рядом с помещением или коридором';
    return 'Выбери соседнее помещение';
}

function businessNote(projected: Game, order: PlacementOrder, destination: Cell) {
    if (order.type !== 'build' && order.type !== 'move') return undefined;
    const rooms = groupRooms(projected.shops).find(group => group.some(room => sameCell(room, destination)));
    if (!rooms) return undefined;
    if (rooms.length === 1) return 'Отдельное заведение';

    const service = rooms.find(room => sameCell(room, destination) && room.zone === 'service');
    return service ? catalog[service.kind].serviceRoomName : `Общий интерьер · ${rooms.length}/${roomLimit} комнаты`;
}

export const PlacementActions = memo(function PlacementActions({
    activeShop, game, order, placement, onCancel, onConfirm
}: Props) {
    const destination = order?.destination;
    const note = placement?.valid && order && destination ? businessNote(placement.next, order, destination) : undefined;
    const failureLabel = placement?.valid === false && placement.reason === 'disconnected' ? 'Нужен проход от входа'
        : placement?.valid === false && placement.reason === 'blocked' ? 'Строительство недоступно'
            : 'Клетка недоступна';
    const moving = order?.type === 'move';
    const confirmedLabel = order?.type === 'expand' ? 'Открыть участок' : moving ? 'Переместить сюда' : 'Построить';

    return (
        <div className={styles['world-footer']}>
            <span aria-live="polite">
                {destination ? (
                    <>
                        <strong>{activeShop.name}</strong> · {moving ? 'бесплатный перенос' : `${activeShop.cost} CR`}
                        {note && <small className={styles['placement-note']}>{note}</small>}
                    </>
                ) : <>{placementHint(game, order)} · <strong>{activeShop.name}</strong></>}
            </span>
            <div className={styles['placement-actions']}>
                <button type="button" onClick={onCancel}>Отмена</button>
                {destination && <button type="button" className={styles['confirm-build']} disabled={!placement?.valid} onClick={onConfirm}>
                    {placement?.valid ? confirmedLabel : failureLabel}
                </button>}
            </div>
        </div>
    );
});
