import { CORRIDOR_COST, GENERATOR_COST, LAND_COST } from '../../../entities/tower';

export const developmentTools = {
  generator: { name: 'Генераторная', cost: GENERATOR_COST, color: 0xf6c776 },
  corridor: { name: 'Коридор', cost: CORRIDOR_COST, color: 0x7ef1ca },
  expand: { name: 'Участок', cost: LAND_COST, color: 0xf3cb85 }
};

export const trafficActivities = [
  { name: 'Тренировка', traffic: 20 },
  { name: 'Прогулка', traffic: 10 },
  { name: 'Чтение', traffic: 8 },
  { name: 'Учёба', traffic: 8 },
  { name: 'Работа над проектом', traffic: 8 },
  { name: 'Уборка', traffic: 5 },
  { name: 'Готовка', traffic: 5 }
] as const;
