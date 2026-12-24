import { expect, it } from 'vitest';
import { items, pt, relay, type RelayAction } from '../../../src/entities/shift';
import { arcTitle } from '../../../src/pages/shift/runtime/action-arc';

const at = { cell: pt(1, 1), position: pt(1, 1), offset: pt(0, 0) };

it('identifies each warehouse object, including both locked doors', () => {
  const titles = [...items, '10' as const].map(id => arcTitle({ ...at, room: 'hall', id }));
  expect(new Set(titles).size).toBe(titles.length);
  expect(titles).toContain('Дверь №09 · Хранилище');
  expect(titles).toContain('Дверь №10 · Приёмка');
  expect(titles).toContain('Грузовая платформа');
});

it('names both guards and distinguishes the two ends of the receiving duct', () => {
  expect(arcTitle({ ...at, room: 'guard', id: 'patrol', inside: false })).toBe('Патрульный');
  expect(arcTitle({ ...at, room: 'guard', id: 'watch', inside: true })).toBe('Дежурный');
  expect(arcTitle({ ...at, room: 'bay', id: 'duct' })).toBe('Решётка вентиляции');
  const titles = (Object.keys(relay) as RelayAction[]).map(id => arcTitle({ ...at, room: 'vent', id }));
  expect(new Set(titles).size).toBe(titles.length);
  expect(titles).toContain('Лестница 10');
  expect(titles).toContain('Кабель К-17');
});
