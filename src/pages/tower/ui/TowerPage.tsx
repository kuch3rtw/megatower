import { useEffect, useRef, useState } from 'react';
import {
  generatorCapacity,
  catalog,
  serviceRoomNames,
  gridFor,
  gameOnFloor,
  groupRooms,
  roomLimit,
  sameCell,
  type FurnitureSprite,
  type Shop,
  type WallTool,
  furnitureNames,
  resaleValue
} from '../../../entities/tower';
import {
  accessibleRamen, canBuildStoryVenue, canBuyStoryFurniture, canSpendOnDevelopment, getStoryDialogue,
  getStoryObjective, hasStoryUnlock, needsFirstCustomer, needsStoryCustomer, storyCoversFurniture, StoryDialogue, StoryObjective
} from '../../../features/story';
import type { TowerFixture } from './scene/scene-art';
import { Tower } from './scene/scene';
import { mountTowerScene } from './scene/mount-tower-scene';
import { canPlace, keepsPlacementConnected, placementSpec, projectPlacement } from '../model/placement';
import { load, useGame } from '../model/store';
import { previewShops, towerPreviewFloors } from './scene/venues';
import { shopColors, wallTools } from './appearance';
import { DeveloperPanel } from './panels/DeveloperPanel';
import { BuildPanel } from './panels/BuildPanel';
import { TrafficPanel } from './panels/TrafficPanel';
import { VenueList } from './panels/VenueList';
import { VenuePanel } from './panels/VenuePanel';
import { menus, menuTitles } from './menu-config';
import { StartupScreen } from './StartupScreen';
import type { Menu, Overlay, VenueView } from './types';
import styles from './tower.module.less';

export function TowerPage() {
  const parent = useRef<HTMLDivElement>(null);
  const sceneLabels = useRef<HTMLDivElement>(null);
  const tower = useRef<Tower | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const previewMode = useRef(false);
  const [loadingProgress, setLoadingProgress] = useState<number | null>(null);
  const [firstFrame, setFirstFrame] = useState(false);
  const [preview, showPreview] = useState(false);
  const [towerFloor, setTowerFloor] = useState<number | null>(null);
  const [towerTool, setTowerTool] = useState<TowerFixture | 'remove' | null>(null);
  const [wallTool, setWallTool] = useState<WallTool | null>(null);
  const [wallChoice, setWallChoice] = useState({ valid: false, selected: false });
  const [interiorGrid, showInteriorGrid] = useState(false);
  const [furnitureValid, setFurnitureValid] = useState(false);
  const [furnitureBlocked, setFurnitureBlocked] = useState('');
  const [buyingFurniture, setBuyingFurniture] = useState(false);
  const [editingFurniture, setEditingFurniture] = useState('');
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [page, setPage] = useState<VenueView>('room');
  const [category, setCategory] = useState('Все');
  const [sheetHeight, setSheetHeight] = useState(30);
  const previousCatalog = useRef<Shop | null>(null);
  function openPage(value: typeof page) {
    setPage(value);
    setSheetHeight(value === 'room' ? 30 : 44);
  }
  const [gridError, setGridError] = useState('');
  const [developerPanel, showDeveloperPanel] = useState(false);
  const [menu, setMenu] = useState<Menu | null>(null);
  const {
    game: savedGame, floor, order, running, reservedEntrance, ready, resetting, sandbox, developer, error, shift,
    setDeveloper, syncDay,
    selectFloor, addFloor, select, selectDevelopment, setSandbox,
    startMove, confirmPlacement, cancelPlacement, run, reset, developGenerator, resizeViewedFloor,
    changeVenueStyle, upgradeVenue, sellFurniture, completeActivity, advanceDialogue
  } = useGame();
  const game = gameOnFloor(savedGame, floor);
  const grid = gridFor(game);
  const floorCount = 1 + (savedGame.upperFloors?.length ?? 0);
  const power = generatorCapacity(savedGame);
  const storyDialogue = ready && !preview ? getStoryDialogue(savedGame) : undefined;
  const storyObjective = ready && !preview && !storyDialogue ? getStoryObjective(savedGame) : undefined;
  const firstCustomer = needsFirstCustomer(savedGame);
  const storyCustomer = needsStoryCustomer(savedGame);
  const canAdmitStoryCustomer = storyCustomer && floor === 0 && Boolean(accessibleRamen(savedGame)?.seats.length);
  const guestLabel = firstCustomer ? 'Впустить первого гостя' : 'Впустить следующего гостя';
  const canBuildKind = (kind: number) => (!savedGame.story || floor === 0) && canBuildStoryVenue(savedGame, kind);
  const controlsDisabled = !ready || preview || resetting || Boolean(storyDialogue);
  const layoutEditingDisabled = controlsDisabled || (running && floor === 0);

  useEffect(() => {
    void load();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !dialog.current?.open) {
        showDeveloperPanel(false);
        useGame.getState().cancelPlacement();
        tower.current?.cancelFurniturePlacement();
        setEditingFurniture('');
        tower.current?.setWallTool(null);
        setWallTool(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    window.addEventListener('focus', syncDay);
    document.addEventListener('visibilitychange', syncDay);
    const interval = window.setInterval(syncDay, 1000);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', syncDay);
      document.removeEventListener('visibilitychange', syncDay);
    };
  }, [syncDay]);

  useEffect(() => {
    if (editingFurniture && (menu || order || layoutEditingDisabled)) {
      tower.current?.cancelFurniturePlacement();
      setEditingFurniture('');
    }
  }, [editingFurniture, menu, order, layoutEditingDisabled]);

  useEffect(() => {
    if (wallTool && (order || editingFurniture)) {
      tower.current?.setWallTool(null);
      setWallTool(null);
    }
  }, [wallTool, order, editingFurniture]);

  useEffect(() => {
    tower.current?.setWallTool(null);
    setWallTool(null);
  }, [floor, preview, running, sandbox]);

  useEffect(() => {
    if (!ready || !parent.current || !sceneLabels.current) {
      return;
    }

    let active = true;
    const scene = new Tower(useGame.getState, previewMode, sceneLabels.current, shop => {
      if (!useGame.getState().game.story?.active) setOverlay({ type: 'venue', shop });
    }, (valid, reason) => {
      setFurnitureValid(valid);
      setFurnitureBlocked(reason ?? '');
    }, (shop, id, name, footprint, image, flipped) => {
      if (!useGame.getState().game.story?.active) setOverlay({ type: 'furniture', shop, id, name, footprint, image, flipped });
    },
    (valid, selected) => setWallChoice({ valid, selected }),
    progress => { if (active) setLoadingProgress(progress); },
    () => { if (active) setFirstFrame(true); });
    tower.current = scene;
    const unmount = mountTowerScene(parent.current, scene, () => useGame.getState().running);
    return () => {
      active = false;
      tower.current = null;
      unmount();
    };
  }, [ready]);

  useEffect(() => {
    if (overlay && !storyDialogue && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
    } else if ((!overlay || storyDialogue) && dialog.current?.open) {
      dialog.current.close();
    }
  }, [overlay, Boolean(storyDialogue)]);

  function selectTowerFloor(floor: number | null) {
    setTowerFloor(floor);
    tower.current?.showTowerFloor(floor);
  }

  function showMode(mode: 'game' | 'preview' | 'sandbox' | 'tower') {
    cancelPlacement();
    const active = mode === 'preview' || mode === 'tower';
    previewMode.current = active;
    showPreview(active);
    setSandbox(mode === 'sandbox');
    setTowerTool(null);
    tower.current?.setTowerTool(null);
    selectTowerFloor(mode === 'tower' ? towerPreviewFloors.length - 1 : null);
    setMenu(null);
  }

  async function changeDeveloper(active: boolean) {
    if (await setDeveloper(active)) {
      showMode('game');
      showDeveloperPanel(active);
      setOverlay(null);
      tower.current?.cancelFurniturePlacement();
      tower.current?.setWallTool(null);
      setEditingFurniture('');
      setWallTool(null);
    }
  }

  function chooseShop(kind: number) {
    if (order?.type !== 'build' || order.kind !== kind) select(kind);
    setMenu(null);
  }

  function chooseWallTool(tool: WallTool) {
    cancelPlacement();
    tower.current?.cancelFurniturePlacement();
    setEditingFurniture('');
    tower.current?.setWallTool(tool);
    setWallTool(tool);
    setMenu(null);
  }

  function chooseDevelopment(tool: 'corridor' | 'expand') {
    selectDevelopment(tool);
    setMenu(null);
  }

  function chooseGenerator() {
    if (previewMode.current) return;
    const development = developGenerator();
    if (development?.type === 'placement') {
      setMenu(null);
    } else if (development?.type === 'upgraded') {
      tower.current?.animateConstruction([development.cell], 0xf6c776, 950);
    }
  }

  function buildNextFloor() {
    if (addFloor()) {
      tower.current?.flashNewFloor();
      setMenu(null);
    }
  }

  function inspectVenue(shop: Shop) {
    cancelPlacement();
    setMenu(null);
    setOverlay({ type: 'venue', shop });
  }

  function applyPlacement() {
    if (previewMode.current) {
      return;
    }
    const placed = confirmPlacement();
    if (placed) {
      const duration = order?.type === 'build' ? 2400 : order?.type === 'expand' ? 950 : 720;
      tower.current?.animateConstruction([placed], placed.color, duration, order?.type === 'build' ? placed : undefined);
    }
  }

  function viewCampaignFloor(index: number) {
    tower.current?.cancelFurniturePlacement();
    setEditingFurniture('');
    selectFloor(index);
  }

  async function resetProgress() {
    if (await reset()) {
      tower.current?.resetZoom();
      setOverlay(null);
    }
  }

  const activeShop = placementSpec(game, order);
  const destination = order?.destination;
  const connected = !order || !destination || floor !== 0
    || keepsPlacementConnected(game, order, destination, shift?.entry);
  const placeable = order && destination && connected
    && canPlace(game, order, destination, floor === 0 ? reservedEntrance : undefined);
  const plannedBusiness = order && (order.type === 'build' || order.type === 'move') && destination && placeable
    ? groupRooms(projectPlacement(game, order, destination).shops).find(rooms => rooms.some(room => sameCell(room, destination)))
    : undefined;
  const plannedRoomCount = plannedBusiness?.length;
  const plannedService = plannedBusiness?.find(room => destination && sameCell(room, destination) && room.zone === 'service');
  const moving = order?.type === 'move';
  const expanding = order?.type === 'expand';
  const layingCorridor = order?.type === 'corridor';
  const confirmedLabel = expanding ? 'Открыть участок' : moving ? 'Переместить сюда' : 'Построить';
  const placementHint = order?.type === 'generator' ? 'Выбери свободную клетку для генераторной 1×1' : expanding ? 'Выбери участок на границе квартала'
    : moving ? 'Выбери свободную клетку для переноса'
      : !game.shops.length && !game.corridors?.length ? 'Коснись выделенной стартовой клетки'
        : layingCorridor ? 'Выбери клетку рядом с помещением или коридором' : 'Выбери соседнее помещение';
  function startFurnitureEdit(shop: Shop, id: string, label: string) {
    setBuyingFurniture(false);
    cancelPlacement();
    if (tower.current?.beginFurniturePlacement(shop, id)) {
      setEditingFurniture(label);
      setOverlay(null);
    }
  }

  const viewedRoom = overlay?.type === 'venue' ? overlay.shop : null;
  function buyFurniture(shop: Shop, name: FurnitureSprite, price: number) {
    cancelPlacement();
    if (tower.current?.beginFurniturePurchase(shop, name)) {
      setBuyingFurniture(true);
      setEditingFurniture(`${furnitureNames[name]} · ${price ? `${price} CR` : 'за счёт задания'}`);
      setOverlay(null);
    }
  }

  function sellInspectedFurniture(room: Shop, id: string) {
    if (!previewMode.current && sellFurniture(room, id)) {
      tower.current?.animateConstruction([room], 0xffbd88, 440);
      setOverlay(null);
    }
  }

  const inspected = viewedRoom && (preview ? viewedRoom : game.shops.find(room => sameCell(room, viewedRoom)));
  useEffect(() => {
    if (viewedRoom && !preview) return tower.current?.focusRoom(viewedRoom);
  }, [viewedRoom, preview]);
  const roomSheet = Boolean(inspected && !preview);
  const selectedFurniture = overlay?.type === 'furniture' ? overlay : null;

  function applyBusinessUpgrade(room: Shop) {
    if (previewMode.current) return;
    const updatedRooms = upgradeVenue(room);
    if (updatedRooms) {
      tower.current?.animateConstruction(updatedRooms, catalog[room.kind].color, 1200);
    }
  }

  const saleRoom = selectedFurniture && game.shops.find(room => sameCell(room, selectedFurniture.shop));
  const refund = selectedFurniture && saleRoom ? resaleValue(saleRoom, selectedFurniture.id) : 0;
  const floorPreview = towerFloor === null ? null : towerPreviewFloors[towerFloor];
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
    <main className={styles['shell']} aria-busy={!firstFrame} ref={node => { if (node) node.inert = !firstFrame; }}>
      <section className={styles['stage']} aria-label="Игровая площадка">
        <div className={`${styles.scene}${activeShop ? ` ${styles['is-building']}` : ''}`} ref={parent} />
        <div className={styles['scene-labels']} ref={sceneLabels} aria-hidden="true" />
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
              onChange={event => viewCampaignFloor(Number(event.target.value))}>{Array.from({length:floorCount}, (_, i) => <option key={i} value={i}>{String(i + 1).padStart(2,'0')}</option>)}</select></label>}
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
              {!menu && !overlay && !order && !editingFurniture && !wallTool && storyObjective && (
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
            {editingFurniture && !order && !menu && <div className={styles['world-footer']}>
              <span><strong>{editingFurniture}.</strong> <span aria-live="polite">{furnitureBlocked || 'Перетащи предмет или коснись пола в доступной комнате.'}</span></span>
              <div className={styles['placement-actions']}>
                <button type="button" onClick={() => {
                  tower.current?.cancelFurniturePlacement();
                  setEditingFurniture('');
                  if (previousCatalog.current) {setOverlay({type:'venue', shop:previousCatalog.current}); previousCatalog.current = null; openPage('catalog');}
                }}>Отмена</button>
                <button type="button" disabled={!ready} onClick={() => tower.current?.rotateFurniturePreview()}>Повернуть на 90°</button>
                <button type="button" className={styles['confirm-build']} disabled={layoutEditingDisabled || !furnitureValid} onClick={() => {
                  if (tower.current?.confirmFurniturePlacement()) {
                    previousCatalog.current = null; openPage('room'); setCategory('Все');
                    setEditingFurniture('');
                  }
                }}>{buyingFurniture ? 'Купить и поставить' : 'Поставить'}</button>
              </div>
            </div>}
            {wallTool && !menu && <div className={styles['world-footer']}>
              <span aria-live="polite"><strong>{wallTools[wallTool]}.</strong> {wallChoice.selected
                ? wallChoice.valid ? 'Подтверди изменение.' : 'Здесь изменение недоступно.'
                : 'Коснись границы между помещениями.'}</span>
              <div className={styles['placement-actions']}>
                <button type="button" onClick={() => { tower.current?.setWallTool(null); setWallTool(null); }}>Отмена</button>
                <button type="button" className={styles['confirm-build']} disabled={!wallChoice.valid || layoutEditingDisabled} onClick={() => {
                  if (tower.current?.confirmWallEdit()) setWallTool(null);
                }}>Применить</button>
              </div>
            </div>}
            {activeShop && !preview && !menu && <div className={styles['world-footer']}>
                  <>
                    <span aria-live="polite">
                      {destination
                        ? <><strong>{activeShop.name}</strong> · {moving ? 'бесплатный перенос' : `${activeShop.cost} CR`}{plannedRoomCount !== undefined && <small className={styles['placement-note']}>{plannedRoomCount > 1 ? plannedService ? serviceRoomNames[plannedService.kind] : `Общий интерьер · ${plannedRoomCount}/${roomLimit} комнаты` : 'Отдельное заведение'}</small>}</>
                        : <>{placementHint} · <strong>{activeShop.name}</strong></>}
                    </span>
                    <div className={styles['placement-actions']}>
                      <button type="button" onClick={cancelPlacement}>Отмена</button>
                      {destination && <button type="button" className={styles['confirm-build']} disabled={!placeable} onClick={applyPlacement}>
                        {placeable ? confirmedLabel : connected ? 'Клетка недоступна' : 'Нужен проход от входа'}
                      </button>}
                    </div>
                  </>
            </div>}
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
            onOpen={() => { run(true); setMenu(null); }}
            onActivity={completeActivity} />

          <VenueList hidden={menu !== 'venues'} shops={floorPreview?.shops ?? (preview ? previewShops : game.shops)}
            preview={preview} onOpen={inspectVenue} />
          <section className={styles['control-section']} hidden={menu !== 'settings'}>
            <div className={styles['modes']} role="group" aria-label="Режим просмотра">
              <button type="button" aria-pressed={!preview && !sandbox} disabled={!ready || running || resetting} onClick={() => showMode('game')}>Игра</button>
              <button type="button" aria-pressed={preview && !floorPreview} disabled={!ready || running || resetting || developer} onClick={() => showMode('preview')}>Арт-превью</button>
              <button type="button" aria-pressed={Boolean(floorPreview)} disabled={!ready || running || resetting || developer} onClick={() => showMode('tower')}>Превью башни</button>
              {import.meta.env.DEV && !developer && <button type="button" aria-pressed={sandbox}
                disabled={!ready || running || resetting} onClick={() => showMode('sandbox')}>Тестовый квартал</button>}
              {import.meta.env.DEV && !developer && <button type="button"
                disabled={!ready || running || resetting || sandbox || preview} onClick={() => void changeDeveloper(true)}>Режим разработчика</button>}
            </div>
            {!preview && <form className={styles['floor-grid-form']} key={`${floor}:${grid.width}:${grid.height}`} onSubmit={event => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              if (resizeViewedFloor({ width: Number(data.get('width')), height: Number(data.get('height')) })) {
                setGridError('');
                setMenu(null);
              } else {
                setGridError('Размер должен вмещать все открытые клетки этажа.');
              }
            }}>
              <fieldset disabled={layoutEditingDisabled} onChange={() => setGridError('')}>
                <legend>Сетка {floor + 1}-го этажа</legend>
                <label>Ширина<input name="width" type="number" step="1" min="1" required defaultValue={grid.width} /></label>
                <label>Глубина<input name="height" type="number" step="1" min="1" required defaultValue={grid.height} /></label>
                <button type="submit">Применить</button>
              </fieldset>
              {gridError && <small role="alert">{gridError}</small>}
            </form>}
            <div className={styles['settings-actions']}>
              <button type="button" className={styles['grid-toggle']} aria-pressed={interiorGrid} onClick={() => {
                const next = !interiorGrid;
                showInteriorGrid(next);
                tower.current?.setInteriorGrid(next);
                setMenu(null);
              }}>Сетка интерьера</button>
              {!preview && !developer && <button type="button" className={styles['reset-progress']} disabled={controlsDisabled || running} onClick={() => {
                setMenu(null);
                setOverlay({ type: 'reset' });
              }}>Сбросить прогресс</button>}
            </div>
          </section>
        </aside>}

      <dialog
        ref={dialog}
        className={`${styles['game-dialog']}${overlay?.type === 'venue' ? ` ${preview ? styles['venue-dialog'] : styles['room-sheet']}` : ''}`}
        style={roomSheet ? {minHeight: `min(${sheetHeight}dvh, 100%)`} : undefined}
        aria-labelledby="dialog-title"
        onCancel={event => {
          if (resetting) {
            event.preventDefault();
          }
        }}
        onClose={() => { setOverlay(null); if (!previousCatalog.current) { openPage('room'); setCategory('Все'); } }}
      >
        {inspected && <VenuePanel inspected={inspected} shops={game.shops} cash={game.cash} preview={preview}
          controlsDisabled={controlsDisabled} layoutEditingDisabled={layoutEditingDisabled}
          page={page} openPage={openPage} category={category} setCategory={setCategory}
          sheetHeight={sheetHeight} setSheetHeight={setSheetHeight} thumbnail={name => tower.current?.itemThumbnail(name)}
          onClose={() => setOverlay(null)}
          onExpand={kind => { select(kind); setOverlay(null); }}
          onStyleChange={(room, style) => { if (!previewMode.current) changeVenueStyle(room, style); }}
          furnitureLocked={!hasStoryUnlock(savedGame, 'ramen-furniture')}
          expansionLocked={!canBuildKind(inspected.kind)}
          developmentLocked={!canSpendOnDevelopment(savedGame)}
          coveredByStory={name => storyCoversFurniture(savedGame, inspected.kind, name)}
          canBuy={name => canBuyStoryFurniture(savedGame, inspected.kind, name)}
          onBuy={(shop, name, price) => { previousCatalog.current = shop; buyFurniture(shop, name, price); }}
          onUpgrade={applyBusinessUpgrade}
          onMoveFurniture={startFurnitureEdit}
          onMoveVenue={shop => { startMove(shop); setOverlay(null); }} />}
        {selectedFurniture && (
          <>
            <header className={styles['dialog-heading']}>
              <div>
                <h2 id="dialog-title">{furnitureNames[selectedFurniture.name]}</h2>
                <span>{catalog[selectedFurniture.shop.kind].name}</span>
              </div>
              <button type="button" className={styles['dialog-close']} aria-label="Закрыть" onClick={() => setOverlay(null)}>×</button>
            </header>
            <div className={`${styles['furniture-image']} ${shopColors[selectedFurniture.shop.kind]}`}>
              <img src={selectedFurniture.image} alt={furnitureNames[selectedFurniture.name]}
                className={selectedFurniture.flipped ? styles['furniture-image-flipped'] : undefined} />
            </div>
            <p>Размер на сетке — {selectedFurniture.footprint[2]} × {selectedFurniture.footprint[3]}</p>
            {!preview && <div className={styles['dialog-actions']}>
              <button type="button" className={styles['dialog-primary']} disabled={layoutEditingDisabled}
                onClick={() => startFurnitureEdit(selectedFurniture.shop, selectedFurniture.id, furnitureNames[selectedFurniture.name])}>Переставить</button>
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
              <button type="button" className={styles['dialog-neutral']} disabled={resetting} onClick={() => setOverlay(null)}>Отмена</button>
              <button type="button" className={styles['dialog-danger']} disabled={resetting} onClick={() => void resetProgress()}>
                {resetting ? 'Сбрасываю…' : 'Сбросить прогресс'}
              </button>
            </div>
          </>
        )}
      </dialog>
    </main>
    </>
  );
}
