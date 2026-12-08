import type { Footprint, FurnitureSprite, Shop } from '../../../entities/tower';
import type { menus } from './menu-config';

export type Overlay = { type: 'venue'; shop: Shop }
  | { type: 'furniture'; shop: Shop; id: string; name: FurnitureSprite; footprint: Footprint; image: string; flipped: boolean }
  | { type: 'reset' };

export type Menu = typeof menus[number]['id'];
export type VenueView = 'room' | 'catalog' | 'upgrade';

export type TowerMode = 'game' | 'preview' | 'sandbox' | 'tower';
