import { furnitureDefinition, type FurnitureSprite } from './furniture-definitions';
import { interiors } from './room-grid-config';
import type { Cell, Footprint, FurnitureTransfer } from './types';

export type Product = Omit<FurnitureTransfer, 'placement' | 'paid'> & {
  category: string;
  price: number;
  limit: number;
  role: string;
  requiresLevel?: number;
};

function offer(name: FurnitureSprite, price: number, limit: number, role: string, requiresLevel?: number): Product {
  const { base, baseStops, category } = furnitureDefinition(name);
  return { name, base, baseStops, category, price, limit, role, requiresLevel };
}

const planter = offer('planter', 25, 3, 'Декор');
const shelf = offer('shelf', 55, 2, 'Хранение');
const serviceOffers = [shelf, planter];

type RoomFurniture = { name: FurnitureSprite; base: Footprint; baseStops: Cell[] };

const furnishing = (name: FurnitureSprite, base: Footprint, baseStops: Cell[] = []): RoomFurniture =>
  ({ name, base, baseStops });

const ramenDining = [
  furnishing('booth', interiors.booths[0], [{ x: 2.25, y: 1.75 }]),
  furnishing('booth', interiors.booths[1], [{ x: 2.75, y: 2.75 }]),
  furnishing('planter', interiors.boothPlanter)
];
const ramenCommunal = [
  furnishing('communal', interiors.communal.furnished, [{ x: 1.75, y: 2.75 }, { x: 3.25, y: 2.75 }]),
  furnishing('planter', interiors.communal.planter)
];
export const serviceFurnishings = [furnishing('shelf', [2, 2, 1, 1]), furnishing('planter', [4, 4, 1, 1])];

const arcadeFurnishings = [
  furnishing('cyanCabinet', interiors.arcade.cabinets[0], [{ x: 1.75, y: 1.25 }]),
  furnishing('pinkCabinet', interiors.arcade.cabinets[1], [{ x: 3.75, y: 1.25 }]),
  furnishing('dance', interiors.arcade.stage, [{ x: 2.75, y: 2.75 }])
];
const marketFurnishings = [
  furnishing('shelf', interiors.market.shelf, [{ x: 1.25, y: 2.25 }]),
  furnishing('display', interiors.market.display, [{ x: 2.75, y: 3.25 }]),
  furnishing('planter', interiors.market.planter)
];

export const venueCatalog = {
  ramen: {
    kind: 0, name: 'Лапшичная', cost: 120, price: 9, color: 0xe8a45c, serviceRoomName: 'Служебная кухня',
    sharedCounter: true,
    furnishedByDefault: true,
    furnishings: (rank: number) => rank === 0 ? [] : rank === 2 ? ramenCommunal : ramenDining,
    offers: [offer('booth', 90, 2, 'Посадка посетителя'), offer('communal', 120, 1, 'Два места для посетителей', 2), planter],
    serviceOffers
  },
  arcade: {
    kind: 1, name: 'Аркада', cost: 180, price: 14, color: 0xc878f2, serviceRoomName: 'Кабинет аркады',
    sharedCounter: false,
    furnishedByDefault: false,
    furnishings: () => arcadeFurnishings,
    offers: [offer('cyanCabinet', 85, 3, 'Игровое место'), offer('pinkCabinet', 85, 3, 'Игровое место', 2), planter],
    serviceOffers: [{ ...shelf, category: 'Техника' }, planter]
  },
  market: {
    kind: 2, name: 'Кибермаркет', cost: 240, price: 19, color: 0x55e0c3, serviceRoomName: 'Склад кибермаркета',
    sharedCounter: false,
    furnishedByDefault: false,
    furnishings: () => marketFurnishings,
    offers: [{ ...shelf, baseStops: [{ x: 1.25, y: 1.25 }], role: 'Выкладка' }, offer('display', 100, 2, 'Выкладка', 2), planter],
    serviceOffers
  }
};

export type VenueId = keyof typeof venueCatalog;
type VenueDefinition = (typeof venueCatalog)[VenueId] & { id: VenueId };

// Numeric kinds are persisted in existing saves. The explicit mapping keeps them stable.
const venues = (Object.keys(venueCatalog) as VenueId[]).map(id => ({ ...venueCatalog[id], id }));
export const catalog = Object.fromEntries(venues.map(venue => [venue.kind, venue])) as Record<number, VenueDefinition>;
