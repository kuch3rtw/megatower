// Rooms have only a handful of actors. Insert in depth order and preserve
// submission order for ties. Never retain guest images between frames.
export class DepthLayers<T> {
  private readonly depths: number[] = [];
  private readonly items: T[] = [];

  add(depth: number, item: T) {
    let i = this.items.length;
    while (i > 0 && this.depths[i - 1] > depth) {
      this.items[i] = this.items[i - 1];
      this.depths[i] = this.depths[i - 1];
      i--;
    }
    this.depths[i] = depth;
    this.items[i] = item;
  }

  paint(draw: (item: T) => void) {
    try {
      for (let i = 0; i < this.items.length; i++) draw(this.items[i]);
    } finally {
      this.items.length = this.depths.length = 0;
    }
  }
}
