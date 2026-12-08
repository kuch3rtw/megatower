import {
  catalog, furnitureOffers, groupCounter, groupRooms, interiors, roomFurniture, sameCell, shopAt,
  type Cell, type CounterPlacement, type Footprint, type FurnitureSprite, type Game
} from '../../../entities/tower';
import type { FurnitureEdit } from './types';

type FurnitureItem = Omit<FurnitureEdit, 'room' | 'placement'> & { base: Footprint };
type FurnitureTarget = { room: Cell; column: number; row: number };

export class FurniturePlacement {
  constructor(
    private readonly item: FurnitureItem,
    private readonly rooms: readonly Cell[],
    private target?: FurnitureTarget,
    private rotated = false
  ) {}

  static move(game: Game, room: Cell, id: string) {
    const shop = shopAt(game, room);
    const group = shop && groupRooms(game.shops).find(rooms => rooms.includes(shop));
    if (!shop || !group) return null;

    const counter = id === 'counter' && catalog[shop.kind].sharedCounter ? groupCounter(group) : null;
    const item = counter ? { id, name: 'counter' as const, base: interiors.kitchen.furnished, placement: counter.placement }
      : roomFurniture(shop, group.indexOf(shop)).find(entry => entry.id === id);
    if (!item) return null;

    const source = counter?.shop ?? shop;
    const rooms = counter ? group : game.shops.filter(room => room.kind === shop.kind);
    const { column, row, rotated } = item.placement;
    return new FurniturePlacement({ id, name: item.name, base: item.base, source }, rooms, { room: source, column, row }, rotated);
  }

  static purchase(game: Game, room: Cell, name: FurnitureSprite) {
    const shop = shopAt(game, room);
    const offer = shop && furnitureOffers(shop).find(item => item.name === name);
    return shop && offer ? new FurniturePlacement({ id: name, name, base: offer.base, source: shop, purchase: true }, [shop]) : null;
  }

  canTarget(room: Cell) {
    return this.rooms.some(candidate => sameCell(candidate, room));
  }

  select(target: FurnitureTarget) {
    if (this.target && sameCell(this.target.room, target.room)
      && this.target.column === target.column && this.target.row === target.row) return false;

    this.target = target;
    return true;
  }

  rotate() {
    this.rotated = !this.rotated;
  }

  selection() {
    if (!this.target) return null;
    const { room, column, row } = this.target;
    const placement: CounterPlacement = { column, row, rotated: this.rotated };
    return { ...this.item, room, placement };
  }
}
