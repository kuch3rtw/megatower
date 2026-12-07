import { floorCells } from './room-grid-config';

export const subdivisions = 2;
export const steps = floorCells * subdivisions;
export const fronts = [[1, 0], [0, 1]] as const;
export const directions = [...fronts, [-1, 0], [0, -1]] as const;
