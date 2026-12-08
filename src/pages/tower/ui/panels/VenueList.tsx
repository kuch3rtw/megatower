import { memo } from 'react';
import { businessLevel, catalog, groupRooms, serviceRoomNames, type Shop } from '../../../../entities/tower';
import styles from '../tower.module.less';

type Props = {
  hidden: boolean;
  shops: Shop[];
  preview: boolean;
  onOpen: (shop: Shop) => void;
};

export const VenueList = memo(function VenueList({ hidden, shops, preview, onOpen }: Props) {
  return (
    <section className={styles['control-section']} hidden={hidden}>
      <div className={styles['horizontal-strip']}>
        {groupRooms(shops).map(group => (
          <div className={styles['venue-group']} key={group.map(room => room.x + ',' + room.y).join('|')}>
            <strong>{catalog[group[0].kind].name}{!preview && ' · ур. ' + businessLevel(group)}</strong>
            {group.map(shop => (
              <div key={`${shop.x}:${shop.y}`} className={styles['venue-row']}>
                <button type="button" className={styles['venue-open']} onClick={() => onOpen(shop)}>
                  {shop.zone === 'service' ? serviceRoomNames[shop.kind] : 'Зал'}<small>Клетка {shop.x}, {shop.y}</small>
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
});
