import { conflict, stages, type Item } from './layout';

const key = 'komachi.lab.floor.v1';

// The floor survives trips within this tab. The simulation owns the live orders.
export function storeFloor(level: number, items: Item[]) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ level, items }));
  } catch {
    /* Storage can be disabled. */
  }
}

export function readFloor() {
  try {
    const { level, items } = JSON.parse(sessionStorage.getItem(key) ?? '{}');
    if (!Number.isInteger(level) || !stages[level] || !Array.isArray(items)) return;
    const expected = stages.slice(0, level + 1).flatMap((s) => s.additions);
    if (
      items.length !== expected.length ||
      !expected.every(({ kind }, i) => {
        const item = items[i];
        return (
          item?.kind === kind &&
          Number.isInteger(item.x) &&
          Number.isInteger(item.y) &&
          [0, 90, 180, 270].includes(item.angle)
        );
      })
    )
      return;
    if (items.some((item, i) => conflict(items, i, item, stages[level]))) return;
    return { level: Number(level), items: items as Item[] };
  } catch {
    return;
  }
}
