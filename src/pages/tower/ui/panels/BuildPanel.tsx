import { memo, useEffect, useRef } from 'react';
import {
  businessExpansion, catalog, expansionLots, FLOOR_COST, GENERATOR_COST, generatorSite, gridFor, groupRooms,
  landFor, type Game, type WallTool
} from '../../../../entities/tower';
import { developmentTools } from '../../model/constants';
import { wallTools } from '../appearance';
import { venueArt } from '../venue-appearance';
import styles from '../tower.module.less';

type Props = {
  hidden: boolean;
  game: Game;
  savedGame: Game;
  floor: number;
  floorCount: number;
  power: number;
  selectedKind?: number;
  highlightedKind?: number;
  controlsDisabled: boolean;
  layoutEditingDisabled: boolean;
  canBuildKind: (kind: number) => boolean;
  developmentLocked: boolean;
  onShop: (kind: number) => void;
  onWall: (tool: WallTool) => void;
  onDevelopment: (tool: 'corridor' | 'expand') => void;
  onGenerator: () => void;
  onAddFloor: () => void;
};

export const BuildPanel = memo(function BuildPanel({
  hidden, game, savedGame, floor, floorCount, power, selectedKind, highlightedKind, controlsDisabled, layoutEditingDisabled,
  canBuildKind, developmentLocked, onShop, onWall, onDevelopment, onGenerator, onAddFloor
}: Props) {
  const grid = gridFor(game);
  const highlightedCard = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!hidden) highlightedCard.current?.focus({ preventScroll: true });
  }, [hidden, highlightedKind]);
  return (
    <section className={styles['control-section']} hidden={hidden}>
      <div className={`${styles['shop-grid']} ${styles['horizontal-strip']}`}>
        {Object.values(catalog).map(shop => (
          <button
            type="button"
            key={shop.id}
            ref={shop.kind === highlightedKind ? highlightedCard : undefined}
            className={`${styles['shop-card']} ${venueArt(shop.kind).colorClass}${shop.kind === highlightedKind && !hidden ? ` ${styles['story-build-target']}` : ''}`}
            aria-pressed={selectedKind === shop.kind}
            disabled={controlsDisabled || !canBuildKind(shop.kind) || game.cash < shop.cost}
            onClick={() => onShop(shop.kind)}
          >
            <img src={venueArt(shop.kind).image} alt="" />
            <span>{shop.name}</span>
            <small>{shop.cost} CR</small>
          </button>
        ))}
      </div>
      <div className={`${styles['development-actions']} ${styles['horizontal-strip']}`}>
        {(Object.keys(wallTools) as WallTool[]).map(tool => <button key={tool} type="button"
          className={styles['activity-button']} disabled={layoutEditingDisabled} onClick={() => onWall(tool)}>{wallTools[tool]}</button>)}
        <button type="button" className={styles['activity-button']} disabled={controlsDisabled || developmentLocked || game.cash < developmentTools.corridor.cost} onClick={() => onDevelopment('corridor')}>Коридор <span>{developmentTools.corridor.cost} CR</span></button>
        <button type="button" className={styles['activity-button']} disabled={controlsDisabled || developmentLocked || game.cash < developmentTools.expand.cost || !expansionLots(game).length} onClick={() => onDevelopment('expand')}>Расширить участок <span>{developmentTools.expand.cost} CR</span></button>
        {floor === 0 && <button type="button" className={styles['activity-button']}
          disabled={layoutEditingDisabled || developmentLocked || game.cash < GENERATOR_COST || (!game.generator && !generatorSite(game))}
          onClick={onGenerator}>{game.generator ? `Улучшить генераторную · лимит этажей ${power} → ${power + 1}` : 'Построить генераторную'} <span>{GENERATOR_COST} CR</span></button>}
        <button type="button" className={styles['activity-button']} disabled={controlsDisabled || developmentLocked || game.cash < FLOOR_COST || power <= floorCount} onClick={onAddFloor}>Построить {floorCount + 1}-й этаж <span>{FLOOR_COST} CR</span></button>
      </div>
      <p className={styles['development-count']}>Мощность {power} · этажей {floorCount}.
        {power <= floorCount && (savedGame.generator ? ' Улучши генераторную на первом этаже.'
          : ' Построй и улучши генераторную для нового этажа.')}
        {!savedGame.generator && !generatorSite(savedGame) && ' Для генераторной нужна свободная клетка на первом этаже.'}
      </p>
      {groupRooms(game.shops).some(group => group.length === 2
        && !group.some(room => room.level >= businessExpansion.serviceUnlockLevel)) && <p className={styles['development-count']}>
        Третья комната открывается на ур. {businessExpansion.serviceUnlockLevel}.
      </p>}
      <p className={styles['development-count']}>Открыто клеток {landFor(game).length} из {grid.width * grid.height}</p>
    </section>
  );
});
