import { venueArt } from '../venue-appearance';
import { memo, useEffect, useState, type RefObject } from 'react';
import { catalog, furnitureDefinition, resaleValue, sameCell, type FurnitureSprite, type Game, type Shop } from '../../../../entities/tower';
import { canBuyStoryFurniture, canSpendOnDevelopment, hasStoryUnlock, storyCoversFurniture } from '../../../../features/story';
import { useGame } from '../../model/store';
import type { Overlay, VenueView } from '../types';
import styles from '../tower.module.less';
import { VenuePanel } from './VenuePanel';

type Props = {
    dialogRef: RefObject<HTMLDialogElement>;
    overlay: Overlay | null;
    close: () => void;
    storyOpen: boolean;
    preview: boolean;
    sandbox: boolean;
    resetting: boolean;
    error: string;
    game: Game;
    savedGame: Game;
    controlsDisabled: boolean;
    layoutEditingDisabled: boolean;
    keepCatalog: boolean;
    canBuildKind: (kind: number) => boolean;
    thumbnail: (name: FurnitureSprite) => string | undefined;
    buyFurniture: (shop: Shop, name: FurnitureSprite, price: number) => boolean;
    startFurnitureEdit: (shop: Shop, id: string, label: string) => void;
    sellInspectedFurniture: (shop: Shop, id: string) => void;
    applyBusinessUpgrade: (shop: Shop) => void;
    resetProgress: () => Promise<void>;
};

const initialSheet = { page: 'room' as VenueView, category: 'Все', sheetHeight: 30 };

export const TowerDialog = memo(function TowerDialog({
    dialogRef, overlay, close, storyOpen, preview, sandbox, resetting, error, game, savedGame,
    controlsDisabled, layoutEditingDisabled, keepCatalog, canBuildKind, thumbnail, buyFurniture,
    startFurnitureEdit, sellInspectedFurniture, applyBusinessUpgrade, resetProgress
}: Props) {
    const [{ page, category, sheetHeight }, setSheet] = useState(initialSheet);
    const openPage = (page: VenueView) => setSheet(sheet => ({ ...sheet, page, sheetHeight: page === 'room' ? 30 : 44 }));
    const setCategory = (category: string) => setSheet(sheet => ({ ...sheet, category }));
    const setSheetHeight = (sheetHeight: number) => setSheet(sheet => ({ ...sheet, sheetHeight }));

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const open = Boolean(overlay) && !storyOpen;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [dialogRef, overlay, storyOpen]);

    useEffect(() => {
        if (!overlay && !keepCatalog) setSheet(initialSheet);
    }, [overlay, keepCatalog]);

    const viewedRoom = overlay?.type === 'venue' ? overlay.shop : null;
    const inspected = viewedRoom && (preview ? viewedRoom : game.shops.find(room => sameCell(room, viewedRoom)));
    const roomSheet = Boolean(inspected && !preview);
    const selectedFurniture = overlay?.type === 'furniture' ? overlay : null;
    const saleRoom = selectedFurniture && game.shops.find(room => sameCell(room, selectedFurniture.shop));
    const refund = selectedFurniture && saleRoom ? resaleValue(saleRoom, selectedFurniture.id) : 0;

    return (
        <dialog
            ref={dialogRef}
            className={`${styles['game-dialog']}${overlay?.type === 'venue' ? ` ${preview ? styles['venue-dialog'] : styles['room-sheet']}` : ''}`}
            style={roomSheet ? { minHeight: `min(${sheetHeight}dvh, 100%)` } : undefined}
            aria-labelledby="dialog-title"
            onCancel={event => {
                if (resetting) {
                    event.preventDefault();
                }
            }}
            onClose={event => {
                if (event.currentTarget.open) return;
                close();
                if (!keepCatalog) setSheet(initialSheet);
            }}
        >
            {inspected && <VenuePanel inspected={inspected} shops={game.shops} cash={game.cash} preview={preview}
                controlsDisabled={controlsDisabled} layoutEditingDisabled={layoutEditingDisabled}
                page={page} openPage={openPage} category={category} setCategory={setCategory}
                sheetHeight={sheetHeight} setSheetHeight={setSheetHeight} thumbnail={thumbnail}
                onClose={close}
                onExpand={kind => { useGame.getState().select(kind); close(); }}
                onStyleChange={(room, style) => { if (!preview) useGame.getState().changeVenueStyle(room, style); }}
                furnitureLocked={!hasStoryUnlock(savedGame, 'ramen-furniture')}
                expansionLocked={!canBuildKind(inspected.kind)}
                developmentLocked={!canSpendOnDevelopment(savedGame)}
                coveredByStory={name => storyCoversFurniture(savedGame, inspected.kind, name)}
                canBuy={name => canBuyStoryFurniture(savedGame, inspected.kind, name)}
                onBuy={(shop, name, price) => {
                    if (buyFurniture(shop, name, price)) openPage('catalog');
                }}
                onUpgrade={applyBusinessUpgrade}
                onMoveFurniture={startFurnitureEdit}
                onMoveVenue={shop => { useGame.getState().startMove(shop); close(); }} />}
            {selectedFurniture && (
                <>
                    <header className={styles['dialog-heading']}>
                        <div>
                            <h2 id="dialog-title">{furnitureDefinition(selectedFurniture.name).label}</h2>
                            <span>{catalog[selectedFurniture.shop.kind].name}</span>
                        </div>
                        <button type="button" className={styles['dialog-close']} aria-label="Закрыть" onClick={close}>×</button>
                    </header>
                    <div className={`${styles['furniture-image']} ${venueArt(selectedFurniture.shop.kind).colorClass}`}>
                        <img src={selectedFurniture.image} alt={furnitureDefinition(selectedFurniture.name).label}
                            className={selectedFurniture.flipped ? styles['furniture-image-flipped'] : undefined} />
                    </div>
                    <p>Размер на сетке — {selectedFurniture.footprint[2]} × {selectedFurniture.footprint[3]}</p>
                    {!preview && <div className={styles['dialog-actions']}>
                        <button type="button" className={styles['dialog-primary']} disabled={layoutEditingDisabled}
                            onClick={() => startFurnitureEdit(selectedFurniture.shop, selectedFurniture.id, furnitureDefinition(selectedFurniture.name).label)}>Переставить</button>
                        {selectedFurniture.id !== 'counter' && <button type="button" className={styles['dialog-neutral']} disabled={layoutEditingDisabled}
                            onClick={() => { if (window.confirm(`Продать предмет за ${refund} CR?`)) sellInspectedFurniture(selectedFurniture.shop, selectedFurniture.id); }}>
                            {refund ? `Продать за ${refund} CR` : 'Убрать'}
                        </button>}
                    </div>}
                </>
            )}
            {overlay?.type === 'reset' && (
                <>
                    <h2 id="dialog-title">{sandbox ? 'Сбросить тестовый квартал?' : 'Сбросить прогресс?'}</h2>
                    <p>{sandbox
                        ? 'Вернётся исходная тестовая планировка и 10 000 CR.'
                        : 'Текущее сохранение будет заменено стартовым. Ты начнёшь с одной лапшичной, 350 CR и нулём Traffic.'}</p>
                    {error && <p className={styles['storage-error']} role="alert">{error}</p>}
                    <div className={styles['dialog-actions']}>
                        <button type="button" className={styles['dialog-neutral']} disabled={resetting} onClick={close}>Отмена</button>
                        <button type="button" className={styles['dialog-danger']} disabled={resetting} onClick={() => void resetProgress()}>
                            {resetting ? 'Сбрасываю…' : 'Сбросить прогресс'}
                        </button>
                    </div>
                </>
            )}
        </dialog>
    );
});
