import type { Cell, Entry } from '../../../../entities/tower';
import labelStyles from './labels.module.less';
import { iso } from './scene-art';

export const people = [0x73cadd, 0xe9a67c, 0xc98cec, 0x7eceb5];
export const plazaView = { ...iso(2.5, 2.5), zoom: 2.4 };
export const emptyCells: Cell[] = [];
export const activities = [
  { mark: 'Ест лапшу', duration: 1500, theme: labelStyles['visitor-label--ramen'] },
  { mark: 'Играет', duration: 2100, theme: labelStyles['visitor-label--arcade'] },
  { mark: 'Выбирает', duration: 1750, theme: labelStyles['visitor-label--market'] }
];
export const sceneryDepth = 200;
export const interiorWorkStart = 0.31;
export const interiorWorkEnd = 0.84;
export const towerGroundEntry: Entry = { at: { x: 3.05, y: 3.5 }, outside: { x: 3.05, y: 3.76 }, direction: [0, 1] };
