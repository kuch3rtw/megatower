import { groupRooms } from './engine';
import { wallEdgeKey } from './grid';
import type { Cell, Game, Shop, Wall, WallTool } from './types';
import { doorway, wallLevels } from './room-grid-config';

export type RoomEdge = {
  anchor: Cell;
  axis: Wall;
  owner: Cell;
  positive?: Shop;
  negative?: Shop;
  exterior: boolean;
  front: boolean;
  open: boolean;
  override?: WallTool;
  serviceEntrance?: boolean;
  opening?: { start: number; end: number };
};

export function roomWallHeight(edge: Pick<RoomEdge, 'exterior' | 'front' | 'opening'>) {
  return edge.exterior && !edge.front && !edge.opening ? wallLevels : 0.56;
}

export const roomEdgeKey = wallEdgeKey;

type Quarter = Pick<Game, 'shops' | 'corridors' | 'roomDoors' | 'roomWalls'>;

export function roomEdges({ shops, corridors = [], roomDoors = [], roomWalls = {} }: Quarter) {
  const groups = groupRooms(shops);
  const cellKey = ({ x, y }: Cell) => `${x}:${y}`;
  const byCell = new Map(shops.map(shop => [cellKey(shop), shop]));
  const cells = [...shops, ...corridors];
  const occupied = new Map(cells.map(cell => [cellKey(cell), cell]));
  const doors = new Set(roomDoors.map(([a, b]) => roomEdgeKey(a, b)));
  const edges = new Map<string, RoomEdge>();
  for (const cell of cells) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const neighbor = { x: cell.x + dx, y: cell.y + dy };
      const key = roomEdgeKey(cell, neighbor);
      if (edges.has(key)) {
        continue;
      }
      const [negativeCell, positiveCell] = dx + dy > 0 ? [cell, neighbor] : [neighbor, cell];
      const positive = byCell.get(cellKey(positiveCell));
      const negative = byCell.get(cellKey(negativeCell));
      const positiveSpace = occupied.get(cellKey(positiveCell));
      const negativeSpace = occupied.get(cellKey(negativeCell));
      const exterior = !positiveSpace || !negativeSpace;
      const joined = Boolean(positive && negative
        && groups.some(group => group.includes(positive) && group.includes(negative)));
      const serviceEntrance = joined && (positive?.zone === 'service' || negative?.zone === 'service');
      const open = !exterior && (!positive && !negative || joined && !serviceEntrance);
      const hasDoor = !exterior && !open && (serviceEntrance || !positive || !negative || doors.has(key));
      const override = exterior || serviceEntrance ? undefined : roomWalls[key];
      edges.set(key, {
        anchor: positiveCell, axis: dx ? 'y' : 'x', owner: positive ?? negative ?? positiveSpace ?? negativeSpace ?? cell,
        positive, negative, exterior, front: !positiveSpace, override, serviceEntrance,
        open: override ? override === 'remove' : open,
        opening: (override ? override === 'door' : hasDoor) ? doorway : undefined
      });
    }
  }
  return edges;
}
