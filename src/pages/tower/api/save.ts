import Dexie, { type Table } from 'dexie';
import type { TowerGame } from '../model/calendar';

export type SaveSlot = 'campaign' | 'developer';

class SaveDB extends Dexie {
  saves!: Table<{ id: number; game: TowerGame }, number>;

  constructor() {
    super('megatower');
    this.version(1).stores({ saves: 'id' });
  }
}

const db = new SaveDB();

const saveIds: Record<SaveSlot, number> = { campaign: 1, developer: 2 };

export async function readSave(slot: SaveSlot = 'campaign') {
  return (await db.saves.get(saveIds[slot]))?.game;
}

export function writeSave(game: TowerGame, slot: SaveSlot = 'campaign') {
  return db.saves.put({ id: saveIds[slot], game });
}
