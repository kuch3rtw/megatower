import type { Shop } from '../game/engine';

export const previewShops: Shop[] = [
  { x: 2, y: 2, kind: 0, level: 1 },
  { x: 3, y: 2, kind: 0, level: 1 },
  { x: 2, y: 3, kind: 0, level: 1 },
  { x: 3, y: 3, kind: 1, level: 1 }
];

export const venues = [
  {
    key: 'ramen-cutaway',
    image: new URL('../assets/venues/ramen-cutaway.png', import.meta.url).href,
    frame: { x: 200, y: 8, width: 1374, height: 879, anchorY: 0.62 },
    tileWidth: 111,
    zones: ['Открытая кухня', 'Стойка с посадкой', 'Столик в нише']
  },
  {
    key: 'arcade-cutaway',
    image: new URL('../assets/venues/arcade-cutaway.png', import.meta.url).href,
    frame: { x: 111, y: 0, width: 1554, height: 887, anchorY: 0.577 },
    tileWidth: 112,
    zones: ['Ряд игровых автоматов', 'Площадка ритм-игры', 'Свободный проход']
  },
  {
    key: 'cyber-cutaway',
    image: new URL('../assets/venues/cyber-cutaway.png', import.meta.url).href,
    frame: { x: 63, y: 0, width: 1648, height: 887, anchorY: 0.55 },
    tileWidth: 113,
    zones: ['Витрина электроники', 'Ремонтный стол', 'Касса и стеллажи']
  }
];
