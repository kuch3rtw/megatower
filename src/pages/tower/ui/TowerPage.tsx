import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { catalog, gameOnFloor, generatorCapacity, gridFor, type FurnitureSprite, type Shop } from '../../../entities/tower';
import {
    accessibleRamen, canBuildStoryVenue, canSpendOnDevelopment, getStoryDialogue,
    getStoryObjective, hasStoryUnlock, needsFirstCustomer, needsStoryCustomer, StoryDialogue, StoryObjective
} from '../../../features/story';
import { placementSpec } from '../model/placement';
import { useGame } from '../model/store';
import { useTowerSession } from '../model/use-tower-session';
import { previewShops, towerPreviewFloors } from './scene/venues';
import type { TowerFixture } from './scene/scene-art';
import { useTowerScene } from './scene/use-tower-scene';
import { useLayoutEditing } from './use-layout-editing';
import { wallTools } from './appearance';
import { DeveloperPanel } from './panels/DeveloperPanel';
import { BuildPanel } from './panels/BuildPanel';
import { PlacementActions } from './panels/PlacementActions';
import { SettingsPanel } from './panels/SettingsPanel';
import { TowerDialog } from './panels/TowerDialog';
import { TrafficPanel } from './panels/TrafficPanel';
import { VenueList } from './panels/VenueList';
import { menus, menuTitles } from './menu-config';
import { StartupScreen } from './StartupScreen';
import type { Menu, Overlay, TowerMode } from './types';
import styles from './tower.module.less';

const TowerPage = () => {
    const {
        game: savedGame, floor, order, running, reservedEntrance, ready, resetting, sandbox, developer, error, entry
    } = useTowerSession();
    const [overlay, setOverlay] = useState<Overlay | null>(null);
    const { parent, labels, tower, previewMode, loadingProgress, firstFrame, furnitureChoice, wallChoice } =
        useTowerScene(ready, setOverlay);
    const dialog = useRef<HTMLDialogElement>(null);
    const [preview, showPreview] = useState(false);
    const [towerFloor, setTowerFloor] = useState<number | null>(null);
    const [towerTool, setTowerTool] = useState<TowerFixture | 'remove' | null>(null);
    const [interiorGrid, showInteriorGrid] = useState(false);
    const [developerPanel, showDeveloperPanel] = useState(false);
    const [menu, setMenu] = useState<Menu | null>(null);
    const { cancelPlacement, completeActivity, advanceDialogue, run } = useGame.getState();

    const game = useMemo(() => gameOnFloor(savedGame, floor), [savedGame, floor]);
    const grid = useMemo(() => gridFor(game), [game]);
    const floorCount = 1 + (savedGame.upperFloors?.length ?? 0);
    const power = generatorCapacity(savedGame);
    const { storyDialogue, storyObjective, storyCustomer, canAdmitStoryCustomer, guestLabel } = useMemo(() => {
        const storyDialogue = ready && !preview ? getStoryDialogue(savedGame) : undefined;
        const storyCustomer = needsStoryCustomer(savedGame);
        return {
            storyDialogue,
            storyObjective: ready && !preview && !storyDialogue ? getStoryObjective(savedGame) : undefined,
            storyCustomer,
            canAdmitStoryCustomer: storyCustomer && floor === 0 && Boolean(accessibleRamen(savedGame)?.seats.length),
            guestLabel: needsFirstCustomer(savedGame) ? 'Впустить первого гостя' : 'Впустить следующего гостя'
        };
    }, [savedGame, floor, ready, preview]);
    const canBuildKind = useCallback((kind: number) =>
        (!savedGame.story || floor === 0) && canBuildStoryVenue(savedGame, kind), [savedGame, floor]);
    const controlsDisabled = !ready || preview || resetting || Boolean(storyDialogue);
    const layoutEditingDisabled = controlsDisabled || (running && floor === 0);
    const activeShop = useMemo(() => placementSpec(game, order), [game, order]);
    const floorPreview = towerFloor === null ? null : towerPreviewFloors[towerFloor];
    const viewedRoom = overlay?.type === 'venue' ? overlay.shop : null;
    const closeMenu = useCallback(() => setMenu(null), []);
    const closeOverlay = useCallback(() => setOverlay(null), []);
    const {
        wallTool, furnitureEdit, clearWallTool, clearFurnitureEdit, chooseWallTool, startFurnitureEdit,
        buyFurniture, cancelFurnitureEdit, confirmFurnitureEdit, confirmWallEdit
    } = useLayoutEditing({
        tower, floor, preview, running, sandbox, order, menu, layoutEditingDisabled, setOverlay, closeMenu, cancelPlacement
    });

    useEffect(() => {
        const handleKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !dialog.current?.open) {
                showDeveloperPanel(false);
                cancelPlacement();
                clearFurnitureEdit();
                clearWallTool();
            }
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [cancelPlacement, clearFurnitureEdit, clearWallTool]);

    useEffect(() => {
        if (viewedRoom && !preview) return tower.current?.focusRoom(viewedRoom);
    }, [viewedRoom, preview, tower]);

    const selectTowerFloor = useCallback((floor: number | null) => {
        setTowerFloor(floor);
        tower.current?.showTowerFloor(floor);
    }, [tower]);

    const showMode = useCallback((mode: TowerMode) => {
        cancelPlacement();
        const isPreview = mode === 'preview' || mode === 'tower';
        previewMode.current = isPreview;
        showPreview(isPreview);
        useGame.getState().setSandbox(mode === 'sandbox');
        setTowerTool(null);
        tower.current?.setTowerTool(null);
        selectTowerFloor(mode === 'tower' ? towerPreviewFloors.length - 1 : null);
        closeMenu();
    }, [cancelPlacement, previewMode, tower, selectTowerFloor, closeMenu]);

    const changeDeveloper = useCallback(async (active: boolean) => {
        if (!await useGame.getState().setDeveloper(active)) return;

        showMode('game');
        showDeveloperPanel(active);
        closeOverlay();
        clearFurnitureEdit();
        clearWallTool();
    }, [showMode, closeOverlay, clearFurnitureEdit, clearWallTool]);

    const chooseShop = useCallback((kind: number) => {
        const { order, select } = useGame.getState();
        if (order?.type !== 'build' || order.kind !== kind) select(kind);
        closeMenu();
    }, [closeMenu]);

    const chooseDevelopment = useCallback((tool: 'corridor' | 'expand') => {
        useGame.getState().selectDevelopment(tool);
        closeMenu();
    }, [closeMenu]);

    const chooseGenerator = useCallback(() => {
        if (previewMode.current) return;
        const development = useGame.getState().developGenerator();
        if (development?.type === 'placement') {
            closeMenu();
        } else if (development?.type === 'upgraded') {
            tower.current?.animateConstruction([development.cell], 0xf6c776, 950);
        }
    }, [previewMode, tower, closeMenu]);

    const buildNextFloor = useCallback(() => {
        if (useGame.getState().addFloor()) {
            tower.current?.flashNewFloor();
            closeMenu();
        }
    }, [tower, closeMenu]);

    const inspectVenue = useCallback((shop: Shop) => {
        cancelPlacement();
        closeMenu();
        setOverlay({ type: 'venue', shop });
    }, [cancelPlacement, closeMenu]);

    const applyPlacement = useCallback(() => {
        if (previewMode.current) return;
        const { order, confirmPlacement } = useGame.getState();
        const placed = confirmPlacement();
        if (!placed) return;

        const duration = order?.type === 'build' ? 2400 : order?.type === 'expand' ? 950 : 720;
        tower.current?.animateConstruction([placed], placed.color, duration, order?.type === 'build' ? placed : undefined);
    }, [previewMode, tower]);

    function viewCampaignFloor(index: number) {
        clearFurnitureEdit();
        useGame.getState().selectFloor(index);
    }

    const resetProgress = useCallback(async () => {
        if (await useGame.getState().reset()) {
            tower.current?.resetZoom();
            closeOverlay();
        }
    }, [tower, closeOverlay]);

    const sellInspectedFurniture = useCallback((room: Shop, id: string) => {
        if (!previewMode.current && useGame.getState().sellFurniture(room, id)) {
            tower.current?.animateConstruction([room], 0xffbd88, 440);
            closeOverlay();
        }
    }, [previewMode, tower, closeOverlay]);

    const applyBusinessUpgrade = useCallback((room: Shop) => {
        if (previewMode.current) return;
        const updatedRooms = useGame.getState().upgradeVenue(room);
        if (updatedRooms) tower.current?.animateConstruction(updatedRooms, catalog[room.kind].color, 1200);
    }, [previewMode, tower]);

    const thumbnail = useCallback((name: FurnitureSprite) => tower.current?.itemThumbnail(name), [tower]);
    const toggleInteriorGrid = useCallback(() => {
        const next = !interiorGrid;
        showInteriorGrid(next);
        tower.current?.setInteriorGrid(next);
        closeMenu();
    }, [interiorGrid, tower, closeMenu]);
    const requestReset = useCallback(() => {
        closeMenu();
        setOverlay({ type: 'reset' });
    }, [closeMenu]);
    const openTower = useCallback(() => {
        run(true);
        closeMenu();
    }, [run, closeMenu]);

    const setShell = useCallback((node: HTMLElement | null) => {
        if (node) node.inert = !firstFrame;
    }, [firstFrame]);

    const storyGoal = storyObjective?.completed ? undefined : storyObjective?.goal;
    let objectiveAction;
    if (storyGoal === 'ramen-built') {
        objectiveAction = <button type="button" onClick={() => setMenu('build')}>Открыть строительство</button>;
    } else if (storyGoal === 'ramen-equipped') {
        objectiveAction = <button type="button" onClick={() => setMenu('venues')}>Открыть заведения</button>;
    } else if (storyGoal === 'first-customer-served' || storyGoal === 'ramen-visited') {
        objectiveAction = <button type="button" disabled={floor !== 0} onClick={() => setMenu('traffic')}>Открыть отчёт</button>;
    } else if (storyGoal === 'ramen-capacity') {
        objectiveAction = (
            <>
                <button type="button" onClick={() => setMenu('venues')}>Открыть заведения</button>
                {canBuildKind(0) && game.cash >= catalog[0].cost
                    ? <button type="button" onClick={() => setMenu('build')}>Открыть строительство</button>
                    : <button type="button" disabled={floor !== 0} onClick={() => setMenu('traffic')}>Открыть отчёт</button>}
            </>
        );
    }

    const status = floorPreview ? floorPreview.name : preview ? 'Арт-превью'
        : running ? 'Приём посетителей' : floorCount > 1 ? `Этаж ${floor + 1}` : sandbox ? 'Тестовый квартал' : 'Подготовка';

    return (
        <>
            {!firstFrame && <StartupScreen progress={loadingProgress} savedGameReady={ready} />}
            <main className={styles['shell']} aria-busy={!firstFrame} ref={setShell}>
                <section className={styles['stage']} aria-label="Игровая площадка">
                    <div className={`${styles.scene}${activeShop ? ` ${styles['is-building']}` : ''}`} ref={parent} />
                    <div className={styles['scene-labels']} ref={labels} aria-hidden="true" />
                </section>
                <header className={styles['masthead']}>
                    <div className={styles['brand']}>
                        <div className={styles['brand-mark']} aria-hidden="true"><i /><i /><i /></div>
                        <div>
                            <h1>MEGATOWER <span>// 2099</span></h1>
                            {import.meta.env.DEV && developer ? <button type="button" className={styles['developer-toggle']}
                                aria-expanded={developerPanel} onClick={() => { setMenu(null); showDeveloperPanel(!developerPanel); }}>Режим разработчика</button> :
                                <div className={`${styles.signal}${preview ? ` ${styles.preview}` : ''}`}>{status}</div>}
                        </div>
                    </div>
                    <strong className={styles['wallet']} aria-label="Баланс">{game.cash} CR</strong>
                </header>

                {!floorPreview && <dl className={styles['resources']}>
                    {!preview && <label className={styles['hud-floor']}>Этаж <select aria-label="Этаж" value={floor} disabled={controlsDisabled}
                        onChange={event => viewCampaignFloor(Number(event.target.value))}>{Array.from({ length: floorCount }, (_, i) => <option key={i} value={i}>{String(i + 1).padStart(2, '0')}</option>)}</select></label>}
                    <div>
                        <dt>Трафик</dt>
                        <dd>{game.traffic}</dd>
                    </div>
                    <div>
                        <dt>Обслужено</dt>
                        <dd>{game.served}</dd>
                    </div>
                </dl>}

                <div className={styles['field-actions']}>
                    {!menu && !overlay && !order && !furnitureEdit && !wallTool && storyObjective && (
                        <StoryObjective {...storyObjective} action={objectiveAction} />
                    )}
                    {!menu && <div className={styles['camera-controls']} role="group" aria-label="Камера площадки">
                        <button type="button" aria-label="Уменьшить масштаб" disabled={!ready} onClick={() => tower.current?.zoomBy(-0.15)}>−</button>
                        <button type="button" aria-label="Вернуть обзор площадки" title="Вернуть обзор площадки" disabled={!ready} onClick={() => tower.current?.resetZoom(true)}>⌂</button>
                        <button type="button" aria-label="Увеличить масштаб" disabled={!ready} onClick={() => tower.current?.zoomBy(0.15)}>+</button>
                    </div>}
                    {floorPreview && !menu && <>
                        <div className={styles['floor-picker']} role="group" aria-label="Инфраструктура этажа">
                            {([['lift', 'Лифт'], ['stairs', 'Лестница'], ['remove', 'Убрать']] as const).map(([tool, label]) =>
                                <button key={tool} type="button" aria-pressed={towerTool === tool} onClick={() => {
                                    const next = towerTool === tool ? null : tool;
                                    setTowerTool(next);
                                    tower.current?.setTowerTool(next);
                                }}>{label}</button>)}
                            {towerTool && <span className={styles['tower-tool-hint']} role="status">{towerTool === 'remove'
                                ? 'Коснись клетки лифта или лестницы, чтобы убрать их.' : 'Коснись выделенной клетки для установки.'}</span>}
                        </div>
                        <div className={styles['floor-picker']} role="group" aria-label="Этаж башни">
                            {towerPreviewFloors.map((floor, index) => <button key={floor.name} type="button"
                                aria-pressed={towerFloor === index} aria-label={`Этаж ${index + 1} — ${floor.name}`}
                                onClick={() => selectTowerFloor(index)}>{index + 1} этаж</button>)}
                        </div>
                    </>}
                    {furnitureEdit && !order && !menu && <div className={styles['world-footer']}>
                        <span><strong>{furnitureEdit.label}.</strong> <span aria-live="polite">{furnitureChoice.reason || 'Перетащи предмет или коснись пола в доступной комнате.'}</span></span>
                        <div className={styles['placement-actions']}>
                            <button type="button" onClick={cancelFurnitureEdit}>Отмена</button>
                            <button type="button" disabled={!ready} onClick={() => tower.current?.rotateFurniturePreview()}>Повернуть на 90°</button>
                            <button type="button" className={styles['confirm-build']} disabled={layoutEditingDisabled || !furnitureChoice.valid} onClick={confirmFurnitureEdit}>{furnitureEdit.returnToCatalog ? 'Купить и поставить' : 'Поставить'}</button>
                        </div>
                    </div>}
                    {wallTool && !menu && <div className={styles['world-footer']}>
                        <span aria-live="polite"><strong>{wallTools[wallTool]}.</strong> {wallChoice.selected
                            ? wallChoice.valid ? 'Подтверди изменение.' : 'Здесь изменение недоступно.'
                            : 'Коснись границы между помещениями.'}</span>
                        <div className={styles['placement-actions']}>
                            <button type="button" onClick={clearWallTool}>Отмена</button>
                            <button type="button" className={styles['confirm-build']} disabled={!wallChoice.valid || layoutEditingDisabled} onClick={confirmWallEdit}>Применить</button>
                        </div>
                    </div>}
                    {activeShop && !preview && !menu && <PlacementActions activeShop={activeShop} game={game} floor={floor}
                        order={order} entry={entry} reservedEntrance={reservedEntrance}
                        onCancel={cancelPlacement} onConfirm={applyPlacement} />}
                </div>
                {error && <p className={`${styles['storage-error']} ${styles['world-error']}`} role="alert">{error}</p>}

                {!storyDialogue && <nav className={styles['game-dock']} aria-label="Действия">
                    {menus.map(item => <button
                        type="button"
                        key={item.id}
                        aria-expanded={menu === item.id}
                        disabled={(preview && item.id !== 'venues' && item.id !== 'settings') || (floor > 0 && item.id === 'traffic')}
                        onClick={() => { showDeveloperPanel(false); setMenu(menu === item.id ? null : item.id); }}
                    ><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}
                </nav>}

                {storyDialogue && <StoryDialogue {...storyDialogue} onAdvance={advanceDialogue} />}

                {import.meta.env.DEV && developer && developerPanel && <DeveloperPanel
                    onClose={() => showDeveloperPanel(false)}
                    onExit={() => void changeDeveloper(false)}
                    onReset={() => {
                        if (window.confirm('Сбросить тестовую башню, задания и симулируемую дату?')) {
                            run(false);
                            void resetProgress();
                        }
                    }} />}

                {!storyDialogue && menu && <aside className={styles['control-panel']} aria-label="Управление башней">
                    <header className={styles['control-heading']}>
                        <h2>{menuTitles[menu]}</h2>
                        {menu === 'traffic' && <span>День {game.day}</span>}
                        <button type="button" className={styles['dialog-close']} aria-label="Закрыть меню" onClick={() => setMenu(null)}>×</button>
                    </header>
                    <BuildPanel hidden={menu !== 'build'} game={game} savedGame={savedGame} floor={floor}
                        floorCount={floorCount} power={power} selectedKind={order?.type === 'build' ? order.kind : undefined}
                        controlsDisabled={controlsDisabled} layoutEditingDisabled={layoutEditingDisabled}
                        highlightedKind={storyGoal === 'ramen-built' || storyGoal === 'ramen-capacity' ? 0 : undefined}
                        canBuildKind={canBuildKind}
                        developmentLocked={!canSpendOnDevelopment(savedGame)}
                        onShop={chooseShop} onWall={chooseWallTool} onDevelopment={chooseDevelopment}
                        onGenerator={chooseGenerator} onAddFloor={buildNextFloor} />

                    <TrafficPanel hidden={menu !== 'traffic'} game={game} controlsDisabled={controlsDisabled} running={running}
                        openLabel={storyCustomer ? guestLabel : 'Открыть башню'}
                        canOpen={storyCustomer ? canAdmitStoryCustomer : hasStoryUnlock(savedGame, 'open-ramen') && game.traffic > 0}
                        onOpen={openTower}
                        onActivity={completeActivity} />

                    <VenueList hidden={menu !== 'venues'} shops={floorPreview?.shops ?? (preview ? previewShops : game.shops)}
                        preview={preview} onOpen={inspectVenue} />
                    <SettingsPanel hidden={menu !== 'settings'} floor={floor} grid={grid} ready={ready} running={running}
                        resetting={resetting} sandbox={sandbox} preview={preview} towerPreview={Boolean(floorPreview)}
                        developer={developer} controlsDisabled={controlsDisabled} layoutEditingDisabled={layoutEditingDisabled}
                        interiorGrid={interiorGrid} showMode={showMode} changeDeveloper={changeDeveloper} closeMenu={closeMenu}
                        toggleInteriorGrid={toggleInteriorGrid} requestReset={requestReset} />
                </aside>}

                <TowerDialog dialogRef={dialog} overlay={overlay} close={closeOverlay} storyOpen={Boolean(storyDialogue)}
                    preview={preview} sandbox={sandbox} resetting={resetting} error={error} game={game} savedGame={savedGame}
                    controlsDisabled={controlsDisabled} layoutEditingDisabled={layoutEditingDisabled}
                    keepCatalog={Boolean(furnitureEdit?.returnToCatalog)} canBuildKind={canBuildKind} thumbnail={thumbnail}
                    buyFurniture={buyFurniture} startFurnitureEdit={startFurnitureEdit} sellInspectedFurniture={sellInspectedFurniture}
                    applyBusinessUpgrade={applyBusinessUpgrade} resetProgress={resetProgress} />
            </main>
        </>
    );
};

export { TowerPage };
