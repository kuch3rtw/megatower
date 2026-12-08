import { catalog, type VenueId } from '../../../entities/tower';
import type { Material } from './scene/room-materials';
import styles from './tower.module.less';

type VenueAppearance = {
  colorClass: string;
  palette: { floor: number; trim: number; wall: number; light: number; rim: number; floorMap: Material; wallMap: Material };
  key: string;
  board: string;
  image: string;
  anchorY: number;
  tileWidth: number;
  zones: string[];
};

export const venueAppearance = {
  ramen: {
    colorClass: styles['shop-amber'],
    palette: { floor: 0x704638, trim: 0x3e2730, wall: 0x854d38, light: 0xffc187, rim: 0xbe8060, floorMap: 'ramenFloor', wallMap: 'ramenWall' },
    key: 'ramen-board',
    board: new URL('./assets/venues/ramen-board.png', import.meta.url).href,
    image: new URL('./assets/venues/ramen-cutaway.png', import.meta.url).href,
    anchorY: 0.62,
    tileWidth: 111,
    zones: ['Открытая кухня', 'Стойка с посадкой', 'Столик в нише']
  },
  arcade: {
    colorClass: styles['shop-violet'],
    palette: { floor: 0x48365a, trim: 0x2d233e, wall: 0x664078, light: 0xf6a3fd, rim: 0x9371b3, floorMap: 'arcadeFloor', wallMap: 'arcadeWall' },
    key: 'arcade-board',
    board: new URL('./assets/venues/arcade-board.png', import.meta.url).href,
    image: new URL('./assets/venues/arcade-cutaway.png', import.meta.url).href,
    anchorY: 0.577,
    tileWidth: 112,
    zones: ['Ряд игровых автоматов', 'Площадка ритм-игры', 'Свободный проход']
  },
  market: {
    colorClass: styles['shop-mint'],
    palette: { floor: 0x35535b, trim: 0x20323f, wall: 0x365966, light: 0x8befd0, rim: 0x72a79e, floorMap: 'marketFloor', wallMap: 'marketWall' },
    key: 'cyber-board',
    board: new URL('./assets/venues/cyber-board.png', import.meta.url).href,
    image: new URL('./assets/venues/cyber-cutaway.png', import.meta.url).href,
    anchorY: 0.55,
    tileWidth: 113,
    zones: ['Витрина электроники', 'Ремонтный стол', 'Касса и стеллажи']
  }
} satisfies Record<VenueId, VenueAppearance>;

export function venueArt(kind: number) {
  return venueAppearance[catalog[kind].id];
}
