import Dexie, { type Table } from 'dexie';
import type { Game } from '../../../entities/tower';

class SaveDB extends Dexie {
  saves!: Table<{ id: number; game: Game }, number>;

  constructor() {
    super('megatower');
    this.version(1).stores({ saves: 'id' });
  }
}

const db = new SaveDB();

const saveId = 1;

export async function readSave() {
  return (await db.saves.get(saveId))?.game;
}

export function writeSave(game: Game) {
  return db.saves.put({ id: saveId, game });
}
