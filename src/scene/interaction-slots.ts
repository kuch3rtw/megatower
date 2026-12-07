import type { Cell, CounterPlacement, FurnitureSprite } from '../game/engine';
import type { Footprint } from './room-grid';

export type InteractionSlot = {
  id: string;
  equipment?: FurnitureSprite;
  role: 'worker' | 'visitor';
  approach: Cell;
  anchor: Cell;
  facing: Cell;
  pose: 'standing' | 'seated';
  action: 'serve' | 'eat' | 'play' | 'browse';
};

export function placeInteractionSlot(slot: InteractionSlot, [, , , depth]: Footprint, placement: CounterPlacement): InteractionSlot {
  const vector = ({ x, y }: Cell) => placement.rotated ? { x: -y, y: x } : { x, y };
  const point = (local: Cell) => {
    const { x, y } = vector(local);
    return { x: placement.column + x + (placement.rotated ? depth : 0), y: placement.row + y };
  };
  return { ...slot, approach: point(slot.approach), anchor: point(slot.anchor), facing: vector(slot.facing) };
}

export class SlotReservations {
  private readonly holders = new Map<string, number>();
  private readonly slots = new Map<number, string>();

  reserve(slot: string, npc: number) {
    if (this.holders.has(slot) || this.slots.has(npc)) return false;
    this.holders.set(slot, npc);
    this.slots.set(npc, slot);
    return true;
  }

  occupied(slot: string) {
    return this.holders.has(slot);
  }

  release(npc: number) {
    const slot = this.slots.get(npc);
    if (slot !== undefined) this.holders.delete(slot);
    this.slots.delete(npc);
  }

  clear() {
    this.holders.clear();
    this.slots.clear();
  }
}
