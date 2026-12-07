import { useRef } from 'react';
import {
  businessLevel, businessUpgradeCost, businessUpgradeEffects, catalog, furnitureNames, furnitureOffers,
  groupRooms, roomFurniture, roomLimit, sameCell, servicePayment, serviceRoomNames,
  type FurnitureSprite, type RoomStyle, type Shop
} from '../../../../entities/tower';
import { venues } from '../scene/venues';
import { shopColors } from '../appearance';
import type { VenueView } from '../types';
import styles from '../tower.module.less';

type Props = {
  inspected: Shop;
  shops: Shop[];
  cash: number;
  preview: boolean;
  controlsDisabled: boolean;
  layoutEditingDisabled: boolean;
  page: VenueView;
  openPage: (page: VenueView) => void;
  category: string;
  setCategory: (category: string) => void;
  sheetHeight: number;
  setSheetHeight: (height: number) => void;
  thumbnail: (name: FurnitureSprite) => string | undefined;
  onClose: () => void;
  onExpand: (kind: number) => void;
  onStyleChange: (shop: Shop, style: RoomStyle) => void;
  furnitureLocked: boolean;
  expansionLocked: boolean;
  developmentLocked: boolean;
  coveredByStory: (name: FurnitureSprite) => boolean;
  canBuy: (name: FurnitureSprite) => boolean;
  onBuy: (shop: Shop, name: FurnitureSprite, price: number) => void;
  onUpgrade: (shop: Shop) => void;
  onMoveFurniture: (shop: Shop, id: string, label: string) => void;
  onMoveVenue: (shop: Shop) => void;
};

function RoomSheetHandle({ height, onHeightChange }: { height: number; onHeightChange: (height: number) => void }) {
  const dragStart = useRef<{ y: number; height: number } | null>(null);
  const cycleHeight = () => onHeightChange(height < 40 ? 44 : height < 72 ? 100 : 30);

  return (
    <button className={styles['sheet-handle']} aria-label="Изменить высоту панели"
      onPointerDown={event => {
        dragStart.current = { y: event.clientY, height };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        const start = dragStart.current;
        if (start) {
          const delta = (start.y - event.clientY) / window.innerHeight * 100;
          onHeightChange(Math.max(30, Math.min(100, start.height + delta)));
        }
      }}
      onPointerUp={event => {
        const start = dragStart.current;
        dragStart.current = null;
        if (start && Math.abs(start.y - event.clientY) > 4) {
          onHeightChange(height < 37 ? 30 : height < 72 ? 44 : 100);
        } else {
          cycleHeight();
        }
      }}
      onPointerCancel={() => {
        onHeightChange(dragStart.current?.height ?? 44);
        dragStart.current = null;
      }}
      onClick={event => { if (!event.detail) cycleHeight(); }} />
  );
}

export function VenuePanel({
  inspected, shops, cash, preview, controlsDisabled, layoutEditingDisabled, page: requestedPage, openPage, category, setCategory,
  sheetHeight, setSheetHeight, thumbnail, onClose, onExpand, onStyleChange, furnitureLocked, expansionLocked, developmentLocked, coveredByStory, canBuy, onBuy, onUpgrade, onMoveFurniture, onMoveVenue
}: Props) {
  const interior = venues[inspected.kind];
  if (!interior) return null;

  const roomSheet = !preview;
  const offers = furnitureOffers(inspected);
  const sectionFor = (name: FurnitureSprite) => name === 'planter' ? 'Декор' : inspected.kind === 1 ? 'Техника' : 'Зал';
  const sections = ['Все', ...new Set(offers.map(item => sectionFor(item.name)))];
  const inspectedGroup = groupRooms(shops).find(group => group.some(shop => sameCell(shop, inspected)));
  const level = inspectedGroup ? businessLevel(inspectedGroup) : inspected.level;
  const upgradeCost = businessUpgradeCost(level);
  const upgradeEffects = businessUpgradeEffects(inspected.kind, level + 1);
  const hasUpgrade = upgradeEffects.furniture.length > 0 || upgradeEffects.serviceRoom;
  const page = requestedPage === 'upgrade' && !hasUpgrade ? 'room' : requestedPage;
  const roomInventory = inspectedGroup
    ? roomFurniture(inspected, inspectedGroup.findIndex(shop => sameCell(shop, inspected))) : [];
  const furnitureChoices = inspectedGroup ? [
    ...(inspected.kind === 0 ? [{ id: 'counter', label: furnitureNames.counter }] : []),
    ...roomInventory.map((item, index) => ({
      id: item.id, label: item.name === 'booth' ? `${furnitureNames.booth} ${index + 1}` : furnitureNames[item.name]
    }))
  ] : [];

  return (
    <>
      <header className={styles['dialog-heading']}>
        {roomSheet && <RoomSheetHandle height={sheetHeight} onHeightChange={setSheetHeight} />}
        {roomSheet && page !== 'room' && <button className={styles['dialog-close']} aria-label="Назад" onClick={() => openPage('room')}>←</button>}
        <div>
          <h2 id="dialog-title">{roomSheet && page === 'catalog' ? 'Обустройство' : roomSheet && page === 'upgrade' ? 'Развитие заведения' : inspected.zone === 'service' ? serviceRoomNames[inspected.kind] : catalog[inspected.kind].name}</h2>
          {!preview && <span>Уровень {level} · клетка {inspected.x}, {inspected.y}</span>}
        </div>
        <button type="button" className={styles['dialog-close']} aria-label="Закрыть" onClick={() => onClose()}>×</button>
      </header>
      <div className={styles['venue-view']}>
        <div className={`${styles['venue-image']} ${shopColors[inspected.kind]}`}>
          <img src={interior.image} alt={`${catalog[inspected.kind].name}. ${interior.zones.join(', ')}.`} />
        </div>
        <div className={styles['venue-facts']}>
          <h3>Интерьер</h3>
          <ul>{interior.zones.map(zone => <li key={zone}>{zone}</li>)}</ul>
          {roomSheet && page === 'room' && <>
            <div className={styles['room-summary']}><span>Комнат <b>{inspectedGroup?.length}</b></span><span>За обслуживание <b>{servicePayment(inspected)} CR</b></span></div>
            <div className={styles['room-actions']}>
              <button disabled={furnitureLocked} onClick={() => openPage('catalog')}><span aria-hidden="true">▤</span>Мебель</button>
              {hasUpgrade && <button disabled={developmentLocked} className={styles['room-upgrade']} onClick={() => openPage('upgrade')}><span aria-hidden="true">↑</span>Развитие</button>}
              <button disabled={layoutEditingDisabled || expansionLocked || (inspectedGroup?.length ?? 1) >= roomLimit} onClick={() => onExpand(inspected.kind)}><span aria-hidden="true">⤢</span>Расширить</button>
            </div>
          </>}
          {!preview && !furnitureLocked && page === 'catalog' && <section className={`${styles['furniture-catalog']} ${styles['offer-strip']}`}>
            <nav className={`${styles['category-list']} ${styles['horizontal-strip']}`} aria-label="Категории">{sections.map(section => <button key={section} aria-pressed={category === section} onClick={() => setCategory(section)}>{section}</button>)}</nav><div className={`${styles['offers-list']} ${styles['horizontal-strip']}`}>
            {offers.filter(item => category === 'Все' || sectionFor(item.name) === category).map(offer => {
              const owned = roomInventory.filter(item => item.name === offer.name).length;
              const covered = coveredByStory(offer.name);
              const price = covered ? 0 : offer.price;
              const locked = (level ?? 1) < (offer.requiresLevel ?? 1);
              return <button key={offer.name} type="button" className={`${styles['dialog-neutral']} ${styles['dialog-primary']}`}
                disabled={layoutEditingDisabled || !canBuy(offer.name) || locked || owned >= offer.limit || cash < price}
                onClick={() => onBuy(inspected, offer.name, price)}>
                <img alt="" src={thumbnail(offer.name)} />
                <strong>{furnitureNames[offer.name]}</strong>
                <span className={styles.price}>{covered ? 'За счёт задания' : `${price} CR`}</span>
                <small>{offer.base[2]}×{offer.base[3]} · {offer.role} · {owned}/{offer.limit}{locked ? ` · с ур. ${offer.requiresLevel}` : owned >= offer.limit ? ' · лимит комнаты' : cash < price ? ` · не хватает ${price - cash} CR` : ''}</small>
              </button>;
            })}
          </div></section>}
          {roomSheet && page === 'upgrade' && <>
            <div className={styles['level-change']}>
              <strong>Уровень {level} <span>→ {level + 1}</span></strong>
              <span className={styles.price}>{upgradeCost} CR</span>
            </div>
            {!!upgradeEffects.furniture.length && <div className={`${styles['horizontal-strip']}`}>
              {upgradeEffects.furniture.map(product => <div className={styles['unlock-card']} key={product.name}>
                <img alt="" src={thumbnail(product.name)} />
                <strong>{furnitureNames[product.name]}</strong>
                <small>{product.role}</small>
              </div>)}
            </div>}
            {upgradeEffects.serviceRoom && <p>Откроется помещение «{serviceRoomNames[inspected.kind]}».</p>}
            <button type="button" className={styles['dialog-primary']} disabled={controlsDisabled || developmentLocked || cash < upgradeCost}
              onClick={() => onUpgrade(inspected)}>
              Модернизировать за {upgradeCost} CR
            </button>
            <small>{inspectedGroup && inspectedGroup.length > 1 && `Для всех комнат заведения (${inspectedGroup.length}). `}
              {cash < upgradeCost && `Не хватает ${upgradeCost - cash} CR.`}</small>
          </>}
          {!preview && !furnitureLocked && page === 'catalog' && <div className={`${styles['horizontal-strip']} ${styles['catalog-actions']}`}>
            {furnitureChoices.map(({ id, label }) => <button key={id} type="button" className={`${styles['dialog-neutral']} ${styles['dialog-primary']}`} disabled={layoutEditingDisabled}
              onClick={() => onMoveFurniture(inspected, id, label)}>{label}</button>)}
            <button type="button" className={styles['dialog-primary']} disabled={layoutEditingDisabled}
              onClick={() => onMoveVenue(inspected)}>Переместить заведение</button>
          </div>}
          {!preview && !furnitureLocked && page === 'catalog' && <details className={styles['furniture-catalog']}>
            <summary>Оформление</summary>
            <form className={`${styles['room-style-form']} ${styles['horizontal-strip']}`} key={`${inspected.x}:${inspected.y}`} onSubmit={event => event.preventDefault()} onChange={event => {
              const values = new FormData(event.currentTarget);
              const lighting = values.get('lighting');
              onStyleChange(inspected, {
                finish: values.get('finish') === 'industrial' ? 'industrial' : undefined,
                lighting: lighting === 'warm' || lighting === 'cool' ? lighting : undefined,
                sign: values.has('sign'), decor: values.has('decor')
              });
            }}>
              <label>Отделка <select name="finish" defaultValue={inspected.style?.finish ?? ''}>
                <option value="">Фирменная</option><option value="industrial">Индустриальная</option>
              </select></label>
              <label>Подсветка <select name="lighting" defaultValue={inspected.style?.lighting ?? ''}>
                <option value="">Фирменная</option><option value="warm">Тёплая</option><option value="cool">Холодная</option>
              </select></label>
              <label><input type="checkbox" name="sign" defaultChecked={inspected.style?.sign} /> Настенная вывеска</label>
              <label><input type="checkbox" name="decor" defaultChecked={inspected.style?.decor} /> Напольные вставки</label>

            </form>
          </details>}
        </div>
      </div>
    </>
  );
}
