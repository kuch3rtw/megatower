import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Game } from '../../../src/entities/shift';
import { MissionMap, type Room } from '../../../src/pages/shift/missionMap';

export { planPoint } from '../../../src/pages/shift/missionMap';

export function missionMap(game: Game, selected: Room) {
  return renderToStaticMarkup(createElement(MissionMap, { game, selected, select: () => {} }));
}
