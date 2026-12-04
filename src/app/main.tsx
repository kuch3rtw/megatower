import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Phaser from 'phaser';
import { canExpand, catalog, groupRooms, landFor, quarterLots, roomLimit, sameCell, type FurnitureSprite, type Shop } from '../game/engine';
import { sceneHeight, sceneWidth } from '../scene/scene-art';
import { furnitureNames, roomFurniture, type Footprint } from '../scene/room-grid';
import { Tower } from '../scene/scene';
import { canPlace, developmentTools, load, placementSpec, projectPlacement, useGame } from '../game/store';
import { previewShops, venues } from '../scene/venues';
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

const shopColors = ['shop-amber', 'shop-violet', 'shop-mint'];
type Overlay = { type: 'venue'; shop: Shop }
  | { type: 'furniture'; shop: Shop; id: string; name: FurnitureSprite; footprint: Footprint; image: string; flipped: boolean }
  | { type: 'reset' };
const menus = [
  { id: 'build', label: 'Стройка', icon: '▧' },
  { id: 'traffic', label: 'Трафик', icon: '↯' },
  { id: 'venues', label: 'Заведения', icon: '▤' }
] as const;
type Menu = typeof menus[number]['id'] | 'settings';
const menuTitles: Record<Menu, string> = {
  build: 'Строительство',
  traffic: 'Внешний трафик',
  venues: 'Заведения',
  settings: 'Настройки'
};

function App() {
  const parent = useRef<HTMLDivElement>(null);
  const sceneLabels = useRef<HTMLDivElement>(null);
  const tower = useRef<Tower | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const previewMode = useRef(false);
  const [preview, showPreview] = useState(false);
  const [interiorGrid, showInteriorGrid] = useState(false);
  const [furnitureValid, setFurnitureValid] = useState(false);
  const [furnitureBlocked, setFurnitureBlocked] = useState('');
  const [editingFurniture, setEditingFurniture] = useState('');
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const {
    game, order, running, ready, resetting, sandbox, error, set, select, selectDevelopment, setSandbox,
    startMove, confirmPlacement, cancelPlacement, run, reset
  } = useGame();
  const controlsDisabled = !ready || running || preview || resetting;

  useEffect(() => {
    void load();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !dialog.current?.open) {
        useGame.getState().cancelPlacement();
        tower.current?.cancelFurniturePlacement();
        setEditingFurniture('');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    if (editingFurniture && (menu || order || controlsDisabled)) {
      tower.current?.cancelFurniturePlacement();
      setEditingFurniture('');
    }
  }, [editingFurniture, menu, order, controlsDisabled]);

  useEffect(() => {
    if (!ready || !parent.current || !sceneLabels.current) {
      return;
    }

    const scene = new Tower(previewMode, sceneLabels.current, shop => setOverlay({ type: 'venue', shop }), (valid, reason) => {
      setFurnitureValid(valid);
      setFurnitureBlocked(reason ?? '');
    }, (shop, id, name, footprint, image, flipped) => setOverlay({ type: 'furniture', shop, id, name, footprint, image, flipped }));
    tower.current = scene;
    const phaser = new Phaser.Game({
      type: Phaser.AUTO,
      parent: parent.current,
      width: sceneWidth,
      height: sceneHeight,
      scale: { mode: Phaser.Scale.RESIZE },
      input: { activePointers: 2 },
      scene,
      transparent: true,
      pixelArt: true
    });

    return () => {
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

  function showMode(mode: 'game' | 'preview' | 'sandbox') {
    cancelPlacement();
    const active = mode === 'preview';
    previewMode.current = active;
    showPreview(active);
    setSandbox(mode === 'sandbox');
    tower.current?.resetZoom();
    setMenu(null);
  }

  function applyPlacement() {
    if (previewMode.current) {
      return;
    }
    const placed = confirmPlacement();
    if (placed) {
      tower.current?.flashPlacement(placed);
    }
  }

  async function resetProgress() {
    if (await reset()) {
      tower.current?.resetZoom();
      setOverlay(null);
    }
  }

  const activeShop = placementSpec(game, order);
  const destination = order?.destination;
  const placeable = order && destination && canPlace(game, order, destination);
  const plannedRoomCount = order && (order.type === 'build' || order.type === 'move') && destination && placeable
    ? groupRooms(projectPlacement(game, order, destination).shops).find(rooms => rooms.some(room => sameCell(room, destination)))?.length
    : undefined;
  const moving = order?.type === 'move';
  const expanding = order?.type === 'expand';
  const layingCorridor = order?.type === 'corridor';
  const confirmedLabel = expanding ? 'Открыть участок' : moving ? 'Переместить сюда' : 'Построить';
  const placementHint = expanding ? 'Выбери участок на границе квартала'
    : layingCorridor ? 'Выбери клетку рядом с помещением или коридором'
      : moving ? 'Выбери свободную клетку для переноса' : 'Выбери соседнее помещение';
  function startFurnitureEdit(shop: Shop, id: string, label: string) {
    cancelPlacement();
    if (tower.current?.beginFurniturePlacement(shop, id)) {
      setEditingFurniture(label);
      setOverlay(null);
    }
  }

  const inspected = overlay?.type === 'venue' ? overlay.shop : null;
  const selectedFurniture = overlay?.type === 'furniture' ? overlay : null;
  const inspectedGroup = inspected && groupRooms(game.shops).find(group => group.some(shop => sameCell(shop, inspected)));
  const furnitureChoices = inspected && inspectedGroup ? [
    ...(inspected.kind === 0 ? [{ id: 'counter', label: furnitureNames.counter }] : []),
    ...roomFurniture(inspected, inspectedGroup.findIndex(shop => sameCell(shop, inspected))).map((item, index) => ({
      id: item.id, label: item.name === 'booth' ? `${furnitureNames.booth} ${index + 1}` : furnitureNames[item.name]
    }))
  ] : [];
  const interior = inspected ? venues[inspected.kind] : null;
  const status = preview ? 'Арт-превью' : running ? 'Приём посетителей' : sandbox ? 'Тестовый квартал' : 'Подготовка';

  return (
    <main className="shell">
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
        <button type="button" className="settings-button" aria-label="Настройки" aria-expanded={menu === 'settings'} onClick={() => setMenu(menu === 'settings' ? null : 'settings')}>⚙</button>
      </header>

          <dl className="resources">
            <div>
              <dt>Баланс</dt>
              <dd>{game.cash} <span>CR</span></dd>
            </div>
            <div>
              <dt>Трафик</dt>
              <dd>{game.traffic}</dd>
            </div>
            <div>
              <dt>Обслужено</dt>
              <dd>{game.served}</dd>
            </div>
          </dl>

            <div className="field-actions">
              {!menu && <div className="camera-controls" role="group" aria-label="Камера площадки">
                <button type="button" aria-label="Уменьшить масштаб" disabled={!ready} onClick={() => tower.current?.zoomBy(-0.15)}>−</button>
                <button type="button" aria-label="Вернуть обзор площадки" title="Вернуть обзор площадки" disabled={!ready} onClick={() => tower.current?.resetZoom()}>⌂</button>
                <button type="button" aria-label="Увеличить масштаб" disabled={!ready} onClick={() => tower.current?.zoomBy(0.15)}>+</button>
              </div>}
            {editingFurniture && !order && !menu && <div className="world-footer">
              <span><strong>{editingFurniture}.</strong> <span aria-live="polite">{furnitureBlocked || 'Перетащи предмет или коснись пола в доступной комнате.'}</span></span>
              <div className="placement-actions">
                <button type="button" onClick={() => {
                  tower.current?.cancelFurniturePlacement();
                  setEditingFurniture('');
                }}>Отмена</button>
                <button type="button" disabled={!ready} onClick={() => tower.current?.rotateFurniturePreview()}>Повернуть на 90°</button>
                <button type="button" className="confirm-build" disabled={controlsDisabled || !furnitureValid} onClick={() => {
                  if (tower.current?.confirmFurniturePlacement()) {
                    setEditingFurniture('');
                  }
                }}>Поставить</button>
              </div>
            </div>}
            {activeShop && !preview && !menu && <div className="world-footer">
                  <>
                    <span aria-live="polite">
                      {destination
                        ? <><strong>{activeShop.name}</strong> · {moving ? 'бесплатный перенос' : `${activeShop.cost} CR`}{plannedRoomCount !== undefined && <small className="placement-note">{plannedRoomCount > 1 ? `Общий интерьер · ${plannedRoomCount}/${roomLimit} комнаты` : 'Отдельное заведение'}</small>}</>
                        : <>{placementHint} · <strong>{activeShop.name}</strong></>}
                    </span>
                    <div className="placement-actions">
                      <button type="button" onClick={cancelPlacement}>Отмена</button>
                      {destination && <button type="button" className="confirm-build" disabled={!placeable} onClick={applyPlacement}>
                        {placeable ? confirmedLabel : 'Клетка недоступна'}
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
            disabled={preview && item.id !== 'venues'}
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
                  disabled={controlsDisabled}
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
              <button type="button" className="activity-button" disabled={controlsDisabled || game.cash < developmentTools.corridor.cost} onClick={() => {
                selectDevelopment('corridor');
                setMenu(null);
              }}>Коридор <span>{developmentTools.corridor.cost} CR</span></button>
              <button type="button" className="activity-button" disabled={controlsDisabled || game.cash < developmentTools.expand.cost || !quarterLots.some(lot => canExpand(game, lot))} onClick={() => {
                selectDevelopment('expand');
                setMenu(null);
              }}>Расширить участок <span>{developmentTools.expand.cost} CR</span></button>
            </div>
            <p className="development-count">Открыто клеток {landFor(game).length} из {quarterLots.length}</p>
          </section>

          <section className="control-section" hidden={menu !== 'traffic'}>
            <button type="button" className="open-button" disabled={controlsDisabled || !game.traffic} onClick={() => {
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
              {(preview ? previewShops : game.shops).map((shop, index) => (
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
                    {catalog[shop.kind].name}{!preview && <small>Ур. {shop.level} · клетка {shop.x}, {shop.y}</small>}
                  </button>
                  {!preview && <button
                    type="button"
                    className="venue-upgrade"
                    aria-label={`Улучшить «${catalog[shop.kind].name}» до уровня ${shop.level + 1} за ${100 * shop.level} CR`}
                    disabled={controlsDisabled || game.cash < 100 * shop.level}
                    onClick={() => set({
                      ...game,
                      cash: game.cash - 100 * shop.level,
                      shops: game.shops.map((item, i) => i === index ? { ...item, level: item.level + 1 } : item)
                    })}
                  >↑ {100 * shop.level} CR</button>}
                </div>
              ))}
            </div>
          </section>
          <section className="control-section" hidden={menu !== 'settings'}>
            <div className="modes" role="group" aria-label="Режим просмотра">
              <button type="button" aria-pressed={!preview && !sandbox} disabled={!ready || running || resetting} onClick={() => showMode('game')}>Игра</button>
              <button type="button" aria-pressed={preview} disabled={!ready || running || resetting} onClick={() => showMode('preview')}>Арт-превью</button>
              <button type="button" aria-pressed={sandbox} disabled={!ready || running || resetting} onClick={() => showMode('sandbox')}>Тестовый режим</button>
            </div>
            <div className="settings-actions">
              <button type="button" className="grid-toggle" aria-pressed={interiorGrid} onClick={() => {
                const next = !interiorGrid;
                showInteriorGrid(next);
                tower.current?.setInteriorGrid(next);
                setMenu(null);
              }}>Сетка интерьера</button>
              {!preview && <button type="button" className="reset-progress" disabled={controlsDisabled} onClick={() => {
                setMenu(null);
                setOverlay({ type: 'reset' });
              }}>Сбросить прогресс</button>}
            </div>
          </section>
        </aside>}

      <dialog
        ref={dialog}
        className={overlay?.type === 'venue' ? 'game-dialog venue-dialog' : 'game-dialog'}
        aria-labelledby="dialog-title"
        onCancel={event => {
          if (resetting) {
            event.preventDefault();
          }
        }}
        onClose={() => setOverlay(null)}
      >
        {inspected && interior && (
          <>
            <header className="dialog-heading">
              <div>
                <h2 id="dialog-title">{catalog[inspected.kind].name}</h2>
                {!preview && <span>Уровень {inspected.level} · клетка {inspected.x}, {inspected.y}</span>}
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
                {!preview && furnitureChoices.map(({ id, label }) => <button key={id} type="button" className="dialog-neutral dialog-primary" disabled={controlsDisabled}
                  onClick={() => startFurnitureEdit(inspected, id, label)}>{label}</button>)}
                {!preview && <button type="button" className="dialog-primary" disabled={controlsDisabled} onClick={() => {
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
              <button type="button" className="dialog-primary" disabled={controlsDisabled}
                onClick={() => startFurnitureEdit(selectedFurniture.shop, selectedFurniture.id, furnitureNames[selectedFurniture.name])}>Переставить</button>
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
  );
}

createRoot(document.getElementById('root')!).render(<App />);
