import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Phaser from 'phaser';
import { servicePayment, GENERATOR_COST, generatorCapacity, generatorSite, improveGenerator, businessExpansion, businessLevel, businessUpgradeCost, upgradeBusiness, styleBusiness, catalog, expansionLots, serviceRoomNames, gridFor, resizeFloorGrid, FLOOR_COST, gameOnFloor, groupRooms, landFor, roomLimit, sameCell, type FurnitureSprite, type Shop, type WallTool } from '../game/engine';
import { sceneHeight, sceneWidth, type TowerFixture } from '../scene/scene-art';
import { furnitureNames, roomFurniture, type Footprint } from '../scene/room-grid';
import { businessUpgradeEffects, furnitureOffers } from '../game/furniture-products';
import { projectFurnitureSale, resaleValue } from '../scene/furniture-catalog';
import { Tower } from '../scene/scene';
import { canPlace, keepsPlacementConnected, developmentTools, load, placementSpec, projectPlacement, useGame } from '../game/store';
import { previewShops, towerPreviewFloors, venues } from '../scene/venues';
import './style.css';

const activities = [
  { name: 'Тренировка', traffic: 20 },
  { name: 'Прогулка', traffic: 10 },
  { name: 'Чтение', traffic: 8 },
  { name: 'Учёба', traffic: 8 },
  { name: 'Работа над проектом', traffic: 8 },
  { name: 'Уборка', traffic: 5 },
  { name: 'Готовка', traffic: 5 }
];

const wallTools = { wall: 'Стена', door: 'Дверь', remove: 'Снос стены' } as const;
const shopColors = ['shop-amber', 'shop-violet', 'shop-mint'];
type Overlay = { type: 'venue'; shop: Shop }
  | { type: 'furniture'; shop: Shop; id: string; name: FurnitureSprite; footprint: Footprint; image: string; flipped: boolean }
  | { type: 'reset' };
const menus = [
  { id: 'build', label: 'Строить', icon: '▧' },
  { id: 'traffic', label: 'Отчёт', icon: '↯' },
  { id: 'venues', label: 'Заведения', icon: '▤' },
  { id: 'settings', label: 'Меню', icon: '☰' }
] as const;
type Menu = typeof menus[number]['id'] | 'settings';
const menuTitles: Record<Menu, string> = {
  build: 'Строительство',
  traffic: 'Внешний трафик',
  venues: 'Заведения',
  settings: 'Настройки'
};

function StartupScreen({ progress, savedGameReady }: { progress: number | null; savedGameReady: boolean }) {
  const phase = !savedGameReady ? 'Читаем сохранение…'
    : progress === 1 ? 'Подготавливаем сцену…' : 'Загружаем ресурсы…';
  return (
    <div className="startup-screen">
      <div className="startup-panel">
        <div className="startup-title">MEGATOWER <span>// 2099</span></div>
        <p role="status">{phase} {progress !== null && progress < 1 && <span aria-hidden="true">{Math.floor(progress * 100)}%</span>}</p>
        <progress aria-label="Загрузка игры" max={1} value={progress ?? undefined} />
      </div>
    </div>
  );
}

function App() {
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
  const [page, setPage] = useState<'room' | 'catalog' | 'upgrade'>('room');
  const [category, setCategory] = useState('Все');
  const [sheetHeight, setSheetHeight] = useState(30);
  const dragStart = useRef<{ y: number; height: number } | null>(null);
  const previousCatalog = useRef<Shop | null>(null);
  function openPage(value: typeof page) {
    setPage(value);
    setSheetHeight(value === 'room' ? 30 : 44);
    if (dialog.current) dialog.current.scrollTop = 0;
  }
  const [gridError, setGridError] = useState('');
  const [menu, setMenu] = useState<Menu | null>(null);
  const {
    game: savedGame, floor, order, running, reservedEntrance, ready, resetting, sandbox, error, setViewedFloorGame: set,
    selectFloor, addFloor, select, selectDevelopment, setSandbox,
    startMove, confirmPlacement, cancelPlacement, run, reset
  } = useGame();
  const game = gameOnFloor(savedGame, floor);
  const grid = gridFor(game);
  const floorCount = 1 + (savedGame.upperFloors?.length ?? 0);
  const power = generatorCapacity(savedGame);
  const controlsDisabled = !ready || preview || resetting;
  const layoutEditingDisabled = controlsDisabled || (running && floor === 0);

  useEffect(() => {
    void load();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !dialog.current?.open) {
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
    const scene = new Tower(previewMode, sceneLabels.current, shop => setOverlay({ type: 'venue', shop }), (valid, reason) => {
      setFurnitureValid(valid);
      setFurnitureBlocked(reason ?? '');
    }, (shop, id, name, footprint, image, flipped) => setOverlay({ type: 'furniture', shop, id, name, footprint, image, flipped }),
    (valid, selected) => setWallChoice({ valid, selected }),
    progress => { if (active) setLoadingProgress(progress); },
    () => { if (active) setFirstFrame(true); });
    tower.current = scene;
    const phaser = new Phaser.Game({
      type: Phaser.AUTO,
      parent: parent.current,
      width: sceneWidth,
      height: sceneHeight,
      scale: { mode: Phaser.Scale.NONE },
      input: { activePointers: 2 },
      scene,
      transparent: true,
      pixelArt: true
    });

    const resize = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      if (width > 0 && height > 0 && (phaser.scale.width !== width || phaser.scale.height !== height)) {
        phaser.scale.resize(width, height);
      }
    });
    resize.observe(parent.current!);
    return () => {
      resize.disconnect();
      active = false;
      tower.current = null;
      phaser.destroy(true);
    };
  }, [ready]);

  useEffect(() => {
    if (overlay && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
    } else if (!overlay && dialog.current?.open) {
      dialog.current.close();
    }
  }, [overlay]);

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
    || keepsPlacementConnected(game, order, destination, useGame.getState().shift?.entry);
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
      : !game.shops.length && !game.corridors?.length ? 'Выбери стартовую клетку этажа'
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
      setEditingFurniture(`${furnitureNames[name]} · ${price} CR`);
      setOverlay(null);
    }
  }

  function sellFurniture(room: Shop, id: string) {
    const state = useGame.getState();
    if (!state.ready || state.resetting || (state.running && state.floor === 0) || previewMode.current) return;
    const next = projectFurnitureSale(gameOnFloor(state.game, state.floor), room, id);
    if (next) {
      state.setViewedFloorGame(next);
      tower.current?.animateConstruction([room], 0xffbd88, 440);
      setOverlay(null);
    }
  }

  const inspected = viewedRoom && (preview ? viewedRoom : game.shops.find(room => sameCell(room, viewedRoom)));
  useEffect(() => {
    if (viewedRoom && !preview) return tower.current?.focusRoom(viewedRoom);
  }, [viewedRoom, preview]);
  const roomSheet = Boolean(inspected && !preview);
  const offers = inspected ? furnitureOffers(inspected) : [];
  const sectionFor = (name: FurnitureSprite) => name === 'planter' ? 'Декор' : inspected?.kind === 1 ? 'Техника' : 'Зал';
  const sections = ['Все', ...new Set(offers.map(item => sectionFor(item.name)))];
  const selectedFurniture = overlay?.type === 'furniture' ? overlay : null;
  const inspectedGroup = inspected && groupRooms(game.shops).find(group => group.some(shop => sameCell(shop, inspected)));
  const level = inspectedGroup ? businessLevel(inspectedGroup) : inspected?.level;
  const upgradeCost = level === undefined ? undefined : businessUpgradeCost(level);

  const upgradeEffects = inspected && level !== undefined ? businessUpgradeEffects(inspected.kind, level + 1) : null;

  function applyBusinessUpgrade(room: Shop) {
    const state = useGame.getState();
    if (!state.ready || state.resetting || previewMode.current) return;
    const viewed = gameOnFloor(state.game, state.floor);
    const upgraded = upgradeBusiness(viewed, room);
    if (!upgraded) return;
    state.setViewedFloorGame(upgraded);
    const updatedRooms = upgraded.shops.filter((shop, index) => shop !== viewed.shops[index]);
    tower.current?.animateConstruction(updatedRooms, catalog[room.kind].color, 1200);
  }

  const roomInventory = inspected && inspectedGroup
    ? roomFurniture(inspected, inspectedGroup.findIndex(shop => sameCell(shop, inspected))) : [];
  const furnitureChoices = inspected && inspectedGroup ? [
    ...(inspected.kind === 0 ? [{ id: 'counter', label: furnitureNames.counter }] : []),
    ...roomInventory.map((item, index) => ({
      id: item.id, label: item.name === 'booth' ? `${furnitureNames.booth} ${index + 1}` : furnitureNames[item.name]
    }))
  ] : [];
  const saleRoom = selectedFurniture && game.shops.find(room => sameCell(room, selectedFurniture.shop));
  const refund = selectedFurniture && saleRoom ? resaleValue(saleRoom, selectedFurniture.id) : 0;
  const interior = inspected ? venues[inspected.kind] : null;
  const floorPreview = towerFloor === null ? null : towerPreviewFloors[towerFloor];
  const status = floorPreview ? floorPreview.name : preview ? 'Арт-превью'
    : running ? 'Приём посетителей' : floorCount > 1 ? `Этаж ${floor + 1}` : sandbox ? 'Тестовый квартал' : 'Подготовка';

  return (
    <>
    {!firstFrame && <StartupScreen progress={loadingProgress} savedGameReady={ready} />}
    <main className="shell" aria-busy={!firstFrame} ref={node => { if (node) node.inert = !firstFrame; }}>
      <section className="stage" aria-label="Игровая площадка">
        <div className={activeShop ? 'scene is-building' : 'scene'} ref={parent} />
        <div className="scene-labels" ref={sceneLabels} aria-hidden="true" />
      </section>
      <header className="masthead">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true"><i /><i /><i /></div>
          <div>
            <h1>MEGATOWER <span>// 2099</span></h1>
            <div className={preview ? 'signal preview' : 'signal'}>{status}</div>
          </div>
        </div>
        <strong className="wallet" aria-label="Баланс">{game.cash} CR</strong>
      </header>

          {!floorPreview && <dl className="resources">
            {!preview && <label className="hud-floor">Этаж <select aria-label="Этаж" value={floor} disabled={controlsDisabled}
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

            <div className="field-actions">
              {!menu && <div className="camera-controls" role="group" aria-label="Камера площадки">
                <button type="button" aria-label="Уменьшить масштаб" disabled={!ready} onClick={() => tower.current?.zoomBy(-0.15)}>−</button>
                <button type="button" aria-label="Вернуть обзор площадки" title="Вернуть обзор площадки" disabled={!ready} onClick={() => tower.current?.resetZoom(true)}>⌂</button>
                <button type="button" aria-label="Увеличить масштаб" disabled={!ready} onClick={() => tower.current?.zoomBy(0.15)}>+</button>
              </div>}
            {floorPreview && !menu && <>
            <div className="floor-picker" role="group" aria-label="Инфраструктура этажа">
              {([['lift', 'Лифт'], ['stairs', 'Лестница'], ['remove', 'Убрать']] as const).map(([tool, label]) =>
                <button key={tool} type="button" aria-pressed={towerTool === tool} onClick={() => {
                  const next = towerTool === tool ? null : tool;
                  setTowerTool(next);
                  tower.current?.setTowerTool(next);
                }}>{label}</button>)}
              {towerTool && <span className="tower-tool-hint" role="status">{towerTool === 'remove'
                ? 'Коснись клетки лифта или лестницы, чтобы убрать их.' : 'Коснись выделенной клетки для установки.'}</span>}
            </div>
            <div className="floor-picker" role="group" aria-label="Этаж башни">
              {towerPreviewFloors.map((floor, index) => <button key={floor.name} type="button"
                aria-pressed={towerFloor === index} aria-label={`Этаж ${index + 1} — ${floor.name}`}
                onClick={() => selectTowerFloor(index)}>{index + 1} этаж</button>)}
            </div>
            </>}
            {editingFurniture && !order && !menu && <div className="world-footer">
              <span><strong>{editingFurniture}.</strong> <span aria-live="polite">{furnitureBlocked || 'Перетащи предмет или коснись пола в доступной комнате.'}</span></span>
              <div className="placement-actions">
                <button type="button" onClick={() => {
                  tower.current?.cancelFurniturePlacement();
                  setEditingFurniture('');
                  if (previousCatalog.current) {setOverlay({type:'venue', shop:previousCatalog.current}); previousCatalog.current = null; openPage('catalog');}
                }}>Отмена</button>
                <button type="button" disabled={!ready} onClick={() => tower.current?.rotateFurniturePreview()}>Повернуть на 90°</button>
                <button type="button" className="confirm-build" disabled={layoutEditingDisabled || !furnitureValid} onClick={() => {
                  if (tower.current?.confirmFurniturePlacement()) {
                    previousCatalog.current = null; openPage('room'); setCategory('Все');
                    setEditingFurniture('');
                  }
                }}>{buyingFurniture ? 'Купить и поставить' : 'Поставить'}</button>
              </div>
            </div>}
            {wallTool && !menu && <div className="world-footer">
              <span aria-live="polite"><strong>{wallTools[wallTool]}.</strong> {wallChoice.selected
                ? wallChoice.valid ? 'Подтверди изменение.' : 'Здесь изменение недоступно.'
                : 'Коснись границы между помещениями.'}</span>
              <div className="placement-actions">
                <button type="button" onClick={() => { tower.current?.setWallTool(null); setWallTool(null); }}>Отмена</button>
                <button type="button" className="confirm-build" disabled={!wallChoice.valid || layoutEditingDisabled} onClick={() => {
                  if (tower.current?.confirmWallEdit()) setWallTool(null);
                }}>Применить</button>
              </div>
            </div>}
            {activeShop && !preview && !menu && <div className="world-footer">
                  <>
                    <span aria-live="polite">
                      {destination
                        ? <><strong>{activeShop.name}</strong> · {moving ? 'бесплатный перенос' : `${activeShop.cost} CR`}{plannedRoomCount !== undefined && <small className="placement-note">{plannedRoomCount > 1 ? plannedService ? serviceRoomNames[plannedService.kind] : `Общий интерьер · ${plannedRoomCount}/${roomLimit} комнаты` : 'Отдельное заведение'}</small>}</>
                        : <>{placementHint} · <strong>{activeShop.name}</strong></>}
                    </span>
                    <div className="placement-actions">
                      <button type="button" onClick={cancelPlacement}>Отмена</button>
                      {destination && <button type="button" className="confirm-build" disabled={!placeable} onClick={applyPlacement}>
                        {placeable ? confirmedLabel : connected ? 'Клетка недоступна' : 'Нужен проход от входа'}
                      </button>}
                    </div>
                  </>
            </div>}
            </div>
          {error && <p className="storage-error world-error" role="alert">{error}</p>}

        <nav className="game-dock" aria-label="Действия">
          {menus.map(item => <button
            type="button"
            key={item.id}
            aria-expanded={menu === item.id}
            disabled={(preview && item.id !== 'venues' && item.id !== 'settings') || (floor > 0 && item.id === 'traffic')}
            onClick={() => setMenu(menu === item.id ? null : item.id)}
          ><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}
        </nav>

        {menu && <aside className="control-panel" aria-label="Управление башней">
          <header className="control-heading">
            <h2>{menuTitles[menu]}</h2>
            {menu === 'traffic' && <span>День {game.day}</span>}
            <button type="button" className="dialog-close" aria-label="Закрыть меню" onClick={() => setMenu(null)}>×</button>
          </header>
          <section className="control-section" hidden={menu !== 'build'}>
            <div className="shop-grid">
              {catalog.map((shop, index) => (
                <button
                  type="button"
                  key={shop.name}
                  className={`shop-card ${shopColors[index]}`}
                  aria-pressed={order?.type === 'build' && order.kind === index}
                  disabled={controlsDisabled || game.cash < shop.cost}
                  onClick={() => {
                    if (order?.type !== 'build' || order.kind !== index) {
                      select(index);
                    }
                    setMenu(null);
                  }}
                >
                  <span className="shop-icon" aria-hidden="true"><i /></span>
                  <span>{shop.name}</span>
                  <small>{shop.cost} CR</small>
                </button>
              ))}
            </div>
            <div className="development-actions">
              {(Object.keys(wallTools) as WallTool[]).map(tool => <button key={tool} type="button"
                className="activity-button" disabled={layoutEditingDisabled} onClick={() => {
                  cancelPlacement();
                  tower.current?.cancelFurniturePlacement();
                  setEditingFurniture('');
                  tower.current?.setWallTool(tool);
                  setWallTool(tool);
                  setMenu(null);
                }}>{wallTools[tool]}</button>)}
              <button type="button" className="activity-button" disabled={controlsDisabled || game.cash < developmentTools.corridor.cost} onClick={() => {
                selectDevelopment('corridor');
                setMenu(null);
              }}>Коридор <span>{developmentTools.corridor.cost} CR</span></button>
              <button type="button" className="activity-button" disabled={controlsDisabled || game.cash < developmentTools.expand.cost || !expansionLots(game).length} onClick={() => {
                selectDevelopment('expand');
                setMenu(null);
              }}>Расширить участок <span>{developmentTools.expand.cost} CR</span></button>
              {floor === 0 && <button type="button" className="activity-button"
                disabled={layoutEditingDisabled || game.cash < GENERATOR_COST || (!game.generator && !generatorSite(game))}
                onClick={() => {
                  const state = useGame.getState();
                  if (state.floor !== 0 || state.running || state.resetting || !state.ready || previewMode.current) return;
                  if (!state.game.generator) {
                    selectDevelopment('generator');
                    setMenu(null);
                    return;
                  }
                  const next = improveGenerator(state.game);
                  if (next === state.game || !next.generator) return;
                  state.setViewedFloorGame(next);
                  tower.current?.animateConstruction([next.generator], 0xf6c776, 950);
                }}>{game.generator ? `Улучшить генераторную · лимит этажей ${power} → ${power + 1}` : 'Построить генераторную'} <span>{GENERATOR_COST} CR</span></button>}
              <button type="button" className="activity-button" disabled={controlsDisabled || game.cash < FLOOR_COST || power <= floorCount} onClick={() => {
                if (addFloor()) {
                  tower.current?.flashNewFloor();
                  setMenu(null);
                }
              }}>Построить {floorCount + 1}-й этаж <span>{FLOOR_COST} CR</span></button>
            </div>
            <p className="development-count">Мощность {power} · этажей {floorCount}.
              {power <= floorCount && (savedGame.generator ? ' Улучши генераторную на первом этаже.'
                : ' Построй и улучши генераторную для нового этажа.')}
              {!savedGame.generator && !generatorSite(savedGame) && ' Для генераторной нужна свободная клетка на первом этаже.'}
            </p>
            {groupRooms(game.shops).some(group => group.length === 2
              && !group.some(room => room.level >= businessExpansion.serviceUnlockLevel)) && <p className="development-count">
              Третья комната открывается на ур. {businessExpansion.serviceUnlockLevel}.
            </p>}
            <p className="development-count">Открыто клеток {landFor(game).length} из {grid.width * grid.height}</p>
          </section>

          <section className="control-section" hidden={menu !== 'traffic'}>
            <button type="button" className="open-button" disabled={controlsDisabled || running || !game.traffic} onClick={() => {
              run(true);
              setMenu(null);
            }}>
              {running ? 'Башня открыта…' : 'Открыть башню'}<span aria-hidden="true">↗</span>
            </button>
            <p className="traffic-hint">Отмечай выполненные дела. Каждое даёт трафик раз за игровой день.</p>
            <div className="activity-list traffic-activities">
              {activities.map(({ name, traffic }) => {
                const done = game.done.includes(name);
                return (
                  <button
                    type="button"
                    key={name}
                    className="activity-button"
                    disabled={controlsDisabled || done}
                    onClick={() => set({ ...game, traffic: game.traffic + traffic, done: [...game.done, name] })}
                  >
                    <span>{name}</span><span>{done ? 'Готово ✓' : `+${traffic}`}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="next-day"
              disabled={controlsDisabled}
              onClick={() => set({ ...game, day: game.day + 1, done: [] })}
            >Следующий тестовый день</button>
          </section>

          <section className="control-section" hidden={menu !== 'venues'}>
            <div className="activity-list">
              {groupRooms(floorPreview?.shops ?? (preview ? previewShops : game.shops)).map(group => (
                <div className="venue-group" key={group.map(room => room.x + ',' + room.y).join('|')}>
                  <strong>{catalog[group[0].kind].name}{!preview && ' · ур. ' + businessLevel(group)}</strong>
                  {group.map(shop => (
                <div key={`${shop.x}:${shop.y}`} className="venue-row">
                  <button
                    type="button"
                    className="venue-open"
                    onClick={() => {
                      cancelPlacement();
                      setMenu(null);
                      setOverlay({ type: 'venue', shop });
                    }}
                  >
                    {shop.zone === 'service' ? serviceRoomNames[shop.kind] : 'Зал'}<small>Клетка {shop.x}, {shop.y}</small>
                  </button>

                </div>
                  ))}
                </div>
              ))}
            </div>
          </section>
          <section className="control-section" hidden={menu !== 'settings'}>
            <div className="modes" role="group" aria-label="Режим просмотра">
              <button type="button" aria-pressed={!preview && !sandbox} disabled={!ready || running || resetting} onClick={() => showMode('game')}>Игра</button>
              <button type="button" aria-pressed={preview && !floorPreview} disabled={!ready || running || resetting} onClick={() => showMode('preview')}>Арт-превью</button>
              <button type="button" aria-pressed={Boolean(floorPreview)} disabled={!ready || running || resetting} onClick={() => showMode('tower')}>Превью башни</button>
              <button type="button" aria-pressed={sandbox} disabled={!ready || running || resetting} onClick={() => showMode('sandbox')}>Тестовый режим</button>
            </div>
            {!preview && <form className="floor-grid-form" key={`${floor}:${grid.width}:${grid.height}`} onSubmit={event => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const edited = resizeFloorGrid(game, { width: Number(data.get('width')), height: Number(data.get('height')) });
              if (edited) {
                cancelPlacement();
                set(edited);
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
            <div className="settings-actions">
              <button type="button" className="grid-toggle" aria-pressed={interiorGrid} onClick={() => {
                const next = !interiorGrid;
                showInteriorGrid(next);
                tower.current?.setInteriorGrid(next);
                setMenu(null);
              }}>Сетка интерьера</button>
              {!preview && <button type="button" className="reset-progress" disabled={controlsDisabled || running} onClick={() => {
                setMenu(null);
                setOverlay({ type: 'reset' });
              }}>Сбросить прогресс</button>}
            </div>
          </section>
        </aside>}

      <dialog
        ref={dialog}
        className={overlay?.type === 'venue' ? (preview ? 'game-dialog venue-dialog' : 'game-dialog room-sheet') : 'game-dialog'}
        style={roomSheet ? {height: `${sheetHeight}dvh`, maxHeight: `${sheetHeight}dvh`} : undefined}
        aria-labelledby="dialog-title"
        onCancel={event => {
          if (resetting) {
            event.preventDefault();
          }
        }}
        onClose={() => { setOverlay(null); if (!previousCatalog.current) { openPage('room'); setCategory('Все'); } }}
      >
        {inspected && interior && (
          <>
            {roomSheet && <button className="sheet-handle" aria-label="Изменить высоту панели"
              onPointerDown={e => { dragStart.current = {y: e.clientY, height: sheetHeight}; e.currentTarget.setPointerCapture(e.pointerId); }}
              onPointerMove={e => { const start = dragStart.current; if (start) setSheetHeight(Math.max(30, Math.min(100, start.height + (start.y - e.clientY) / window.innerHeight * 100))); }}
              onPointerUp={e => { const start = dragStart.current; dragStart.current = null; if (start && Math.abs(start.y - e.clientY) > 4) setSheetHeight(sheetHeight < 37 ? 30 : sheetHeight < 72 ? 44 : 100); else setSheetHeight(sheetHeight < 40 ? 44 : sheetHeight < 72 ? 100 : 30); }}
              onPointerCancel={() => {setSheetHeight(dragStart.current?.height ?? 44); dragStart.current = null;}}
              onClick={e => {if (!e.detail) setSheetHeight(sheetHeight < 40 ? 44 : sheetHeight < 72 ? 100 : 30);}} />}
            <header className="dialog-heading">
              {roomSheet && page !== 'room' && <button className="dialog-close" aria-label="Назад" onClick={() => openPage('room')}>←</button>}
              <div>
                <h2 id="dialog-title">{roomSheet && page === 'catalog' ? 'Обустройство' : roomSheet && page === 'upgrade' ? 'Развитие заведения' : inspected.zone === 'service' ? serviceRoomNames[inspected.kind] : catalog[inspected.kind].name}</h2>
                {!preview && <span>Уровень {level} · клетка {inspected.x}, {inspected.y}</span>}
              </div>
              <button type="button" className="dialog-close" aria-label="Закрыть" onClick={() => setOverlay(null)}>×</button>
            </header>
            <div className="venue-view">
              <div className={`venue-image ${shopColors[inspected.kind]}`}>
                <img src={interior.image} alt={`${catalog[inspected.kind].name}. ${interior.zones.join(', ')}.`} />
              </div>
              <div className="venue-facts">
                <h3>Интерьер</h3>
                <ul>{interior.zones.map(zone => <li key={zone}>{zone}</li>)}</ul>
                {roomSheet && page === 'room' && <>
                  <div className="room-summary"><span>Комнат <b>{inspectedGroup?.length}</b></span><span>За обслуживание <b>{servicePayment(inspected)} CR</b></span></div>
                  <div className="room-actions"><button onClick={() => openPage('catalog')}>Мебель</button><button onClick={() => openPage('upgrade')}>Развитие</button><button disabled={layoutEditingDisabled || (inspectedGroup?.length ?? 1) >= roomLimit} onClick={() => { select(inspected.kind); setOverlay(null); }}>Расширить</button></div>
                </>}
                {!preview && page === 'catalog' && <details className="furniture-catalog">
                  <summary>Оформление</summary>
                  <form className="room-style-form" key={`${inspected.x}:${inspected.y}`} onSubmit={event => event.preventDefault()} onChange={event => {
                    const state = useGame.getState();
                    if (!state.ready || state.resetting || previewMode.current) return;
                    const values = new FormData(event.currentTarget);
                    const lighting = values.get('lighting');
                    state.setViewedFloorGame(styleBusiness(gameOnFloor(state.game, state.floor), inspected, {
                      finish: values.get('finish') === 'industrial' ? 'industrial' : undefined,
                      lighting: lighting === 'warm' || lighting === 'cool' ? lighting : undefined,
                      sign: values.has('sign'), decor: values.has('decor')
                    }));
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
                {!preview && page === 'catalog' && <section className={'furniture-catalog offer-strip' + (sheetHeight > 72 ? ' full' : '')}>
                  <nav className="category-list" aria-label="Категории">{sections.map(section => <button key={section} aria-pressed={category === section} onClick={() => setCategory(section)}>{section}</button>)}</nav><div className="offers-list">
                  {offers.filter(item => category === 'Все' || sectionFor(item.name) === category).map(offer => {
                    const owned = roomInventory.filter(item => item.name === offer.name).length;
                    const locked = (level ?? 1) < (offer.requiresLevel ?? 1);
                    return <button key={offer.name} type="button" className="dialog-neutral dialog-primary"
                      disabled={layoutEditingDisabled || locked || owned >= offer.limit || game.cash < offer.price}
                      onClick={() => { previousCatalog.current = inspected; buyFurniture(inspected, offer.name, offer.price); }}>
                      <img alt="" src={tower.current?.itemThumbnail(offer.name)} />
                      {furnitureNames[offer.name]} · {offer.price} CR
                      <small>{offer.base[2]}×{offer.base[3]} · {offer.role} · {owned}/{offer.limit}{locked ? ` · с ур. ${offer.requiresLevel}` : owned >= offer.limit ? ' · лимит комнаты' : game.cash < offer.price ? ` · не хватает ${offer.price - game.cash} CR` : ''}</small>
                    </button>;
                  })}
                </div></section>}
                {!preview && page === 'upgrade' && level !== undefined && upgradeCost !== undefined && upgradeEffects && (
                  upgradeEffects.furniture.length || upgradeEffects.serviceRoom ? <>
                    <h3 className="level-change">{level} → {level + 1} · {upgradeCost} CR</h3>
                    {upgradeEffects.furniture.map(product => <div className="unlock-card" key={product.name}><img alt="" src={tower.current?.itemThumbnail(product.name)} />{furnitureNames[product.name]}<small>{product.role}</small></div>)}
                    <p className="upgrade-effects">На ур. {level + 1} откроются
                      {' '}{[...upgradeEffects.furniture.map(offer => furnitureNames[offer.name]),
                        ...(upgradeEffects.serviceRoom ? [serviceRoomNames[inspected.kind]] : [])].join(' · ')}.</p>
                    <button type="button" className="dialog-primary" disabled={controlsDisabled || game.cash < upgradeCost}
                      onClick={() => applyBusinessUpgrade(inspected)}>
                      Улучшить заведение до ур. {level + 1} · {upgradeCost} CR
                    </button>
                    <small>{inspectedGroup && inspectedGroup.length > 1 && `Для всех комнат заведения (${inspectedGroup.length}). `}
                      {game.cash < upgradeCost && `Не хватает ${upgradeCost - game.cash} CR.`}</small>
                  </> : <p className="upgrade-effects">Все улучшения доступны.</p>
                )}
                {!preview && page === 'catalog' && furnitureChoices.map(({ id, label }) => <button key={id} type="button" className="dialog-neutral dialog-primary" disabled={layoutEditingDisabled}
                  onClick={() => startFurnitureEdit(inspected, id, label)}>{label}</button>)}
                {!preview && page === 'catalog' && <button type="button" className="dialog-primary" disabled={layoutEditingDisabled} onClick={() => {
                  startMove(inspected);
                  setOverlay(null);
                }}>Переместить заведение</button>}
              </div>
            </div>
          </>
        )}
        {selectedFurniture && (
          <>
            <header className="dialog-heading">
              <div>
                <h2 id="dialog-title">{furnitureNames[selectedFurniture.name]}</h2>
                <span>{catalog[selectedFurniture.shop.kind].name}</span>
              </div>
              <button type="button" className="dialog-close" aria-label="Закрыть" onClick={() => setOverlay(null)}>×</button>
            </header>
            <div className={`furniture-image ${shopColors[selectedFurniture.shop.kind]}`}>
              <img src={selectedFurniture.image} alt={furnitureNames[selectedFurniture.name]}
                className={selectedFurniture.flipped ? 'furniture-image-flipped' : undefined} />
            </div>
            <p>Размер на сетке — {selectedFurniture.footprint[2]} × {selectedFurniture.footprint[3]}</p>
            {!preview && <div className="dialog-actions">
              <button type="button" className="dialog-primary" disabled={layoutEditingDisabled}
                onClick={() => startFurnitureEdit(selectedFurniture.shop, selectedFurniture.id, furnitureNames[selectedFurniture.name])}>Переставить</button>
              {selectedFurniture.id !== 'counter' && <button type="button" className="dialog-neutral" disabled={layoutEditingDisabled}
                onClick={() => { if (window.confirm(`Продать предмет за ${refund} CR?`)) sellFurniture(selectedFurniture.shop, selectedFurniture.id); }}>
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
            {error && <p className="storage-error" role="alert">{error}</p>}
            <div className="dialog-actions">
              <button type="button" className="dialog-neutral" disabled={resetting} onClick={() => setOverlay(null)}>Отмена</button>
              <button type="button" className="dialog-danger" disabled={resetting} onClick={() => void resetProgress()}>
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

createRoot(document.getElementById('root')!).render(<App />);
