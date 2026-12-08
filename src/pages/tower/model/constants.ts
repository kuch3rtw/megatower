import {
  buildCorridor, canExpand, canOpenRoom, canPlaceGenerator, CORRIDOR_COST, expand, GENERATOR_COST, improveGenerator,
  LAND_COST, type Cell, type Game
} from '../../../entities/tower';

type DevelopmentDefinition = {
  name: string;
  cost: number;
  color: number;
  groundOnly: boolean;
  requiresPublicAccess: boolean;
  canTarget: (game: Game, cell: Cell) => boolean;
  project: (game: Game, cell: Cell) => Game;
};

export const developmentTools = {
  generator: {
    name: 'Генераторная', cost: GENERATOR_COST, color: 0xf6c776, groundOnly: true, requiresPublicAccess: true,
    canTarget: canPlaceGenerator, project: improveGenerator
  },
  corridor: {
    name: 'Коридор', cost: CORRIDOR_COST, color: 0x7ef1ca, groundOnly: false, requiresPublicAccess: true,
    canTarget: (game, cell) => game.cash >= CORRIDOR_COST && canOpenRoom(game, cell), project: buildCorridor
  },
  expand: {
    name: 'Участок', cost: LAND_COST, color: 0xf3cb85, groundOnly: false, requiresPublicAccess: false,
    canTarget: (game, cell) => game.cash >= LAND_COST && canExpand(game, cell), project: expand
  }
} satisfies Record<string, DevelopmentDefinition>;

export const trafficActivities = [
  { name: 'Тренировка', traffic: 20 },
  { name: 'Прогулка', traffic: 10 },
  { name: 'Чтение', traffic: 8 },
  { name: 'Учёба', traffic: 8 },
  { name: 'Работа над проектом', traffic: 8 },
  { name: 'Уборка', traffic: 5 },
  { name: 'Готовка', traffic: 5 }
] as const;
