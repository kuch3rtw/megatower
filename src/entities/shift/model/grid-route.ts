type Cell = { x:number; y:number };
export const cellKey = ({x,y}:Cell) => x + ',' + y;

// Breadth-first search. Direction order decides ties, including the side
// Ren approaches an object from. The route excludes the starting cell.
export function gridRoute(
  start: Cell,
  directions: readonly Cell[],
  reached: (cell:Cell) => boolean,
  canStep: (from:Cell, to:Cell) => boolean,
) {
  const queue = [start];
  const parent = [-1];
  const seen = new Set([cellKey(start)]);
  for (let i=0; i<queue.length; i++) {
    const cell = queue[i];
    if (reached(cell)) {
      const steps:Cell[] = [];
      for (let j=i; j>0; j=parent[j]) steps.push(queue[j]);
      return steps.reverse();
    }
    for (const d of directions) {
      const next = {x:cell.x+d.x, y:cell.y+d.y};
      const key = cellKey(next);
      if (seen.has(key) || !canStep(cell,next)) continue;
      seen.add(key);
      parent.push(i);
      queue.push(next);
    }
  }
}
