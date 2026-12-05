import { groupRooms, type Cell, type Game, type Shop } from '../game/engine';
import { doorway, wallLevels, type Wall } from './room-grid';

export type RoomEdge = {
  anchor: Cell;
  axis: Wall;
  owner: Cell;
  positive?: Shop;
  negative?: Shop;
  exterior: boolean;
  front: boolean;
  open: boolean;
  opening?: { start: number; end: number };
};

export function roomWallHeight(edge: Pick<RoomEdge, 'exterior' | 'front' | 'opening'>) {
  return edge.exterior && !edge.front && !edge.opening ? wallLevels : 0.56;
}

export function roomEdgeKey(a: Cell, b: Cell) {
  const axis = a.x === b.x ? 'x' : 'y';
  return `${axis}:${Math.max(a.x, b.x)}:${Math.max(a.y, b.y)}`;
}

type Quarter = Pick<Game, 'shops' | 'corridors' | 'roomDoors'>;

export function roomEdges({ shops, corridors = [], roomDoors = [] }: Quarter) {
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
      const open = !exterior && (!positive && !negative || Boolean(positive && negative
        && groups.some(group => group.includes(positive) && group.includes(negative))));
      const hasDoor = !exterior && !open && (!positive || !negative || doors.has(key));
      edges.set(key, {
        anchor: positiveCell, axis: dx ? 'y' : 'x', owner: positive ?? negative ?? positiveSpace ?? negativeSpace ?? cell,
        positive, negative, exterior, front: !positiveSpace, open, opening: hasDoor ? doorway : undefined
      });
    }
  }
  return edges;
}
