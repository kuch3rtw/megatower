import type { SimulationSpeed } from './types';

export class SimulationClock {
  elapsed = 0;

  advance(delta: number, speed: SimulationSpeed) {
    this.elapsed += delta * speed;
    return this.elapsed;
  }
}
