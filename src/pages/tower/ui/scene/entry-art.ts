import { floorHeight, type Entry } from '../../../../entities/tower';
import { box, glow, iso, line, polygon, type Graphics } from './scene-art';

export function drawEntry(g: Graphics, entry: Entry, open: boolean) {
  const { at: { x, y }, direction: [dx, dy] } = entry;
  const edge = (offset: number, height: number) => iso(x + dy * offset, y + dx * offset, height);
  const threshold = edge(0, floorHeight);
  glow(g, threshold.x, threshold.y, 22, 0x79efd1, 0.25);
  polygon(g, [edge(-0.15, 3.2), edge(0.15, 3.2), iso(x + dx * 0.25 + dy * 0.15, y + dy * 0.25 + dx * 0.15, 0),
    iso(x + dx * 0.25 - dy * 0.15, y + dy * 0.25 - dx * 0.15, 0)], 0x4d6371);
  const width = dx ? 0.12 : 0.36;
  const depth = dx ? 0.36 : 0.12;
  box(g, x - width / 2, y - depth / 2, width, depth, 0, floorHeight + 0.3, [0x537a83, 0x243b52, 0x32475c]);
  line(g, edge(-0.15, 3.5), edge(0.15, 3.5), 0x89eac9, 0.95, 1.2);
  if (!open) {
    polygon(g, [edge(-0.15, 3.5), edge(0.15, 3.5), edge(0.15, 22), edge(-0.15, 22)], 0x5c9eac, 0.38);
    line(g, edge(0, 4), edge(0, 22), 0x9ac4c3, 0.85, 0.8);
    line(g, edge(-0.10, 12), edge(0.10, 12), 0xc3e6e2, 0.55, 1);
  }
  for (const offset of [-0.17, 0.17]) {
    const [postX, postY] = [x + dy * offset, y + dx * offset];
    box(g, postX - 0.036, postY - 0.036, 0.072, 0.072, 3, 24, [0x759696, 0x304356, 0x4a6975]);
    line(g, edge(offset, 13), edge(offset, 20), 0xaafce0, 0.85, 1.2);
  }
  box(g, x - width / 2, y - depth / 2, width, depth, 21, 25, [0x78979c, 0x304356, 0x4a6975]);
  line(g, edge(-0.12, 23), edge(0.12, 23), open ? 0x8ef9d7 : 0xe7be87, 1, 1.45);
}
