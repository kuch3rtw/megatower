import { reconcileStory, type StoryGame } from '../../../features/story';
import { lastCalendarDay, type CalendarClock } from '../../../shared/lib/calendar-clock';
import { trafficActivities } from './constants';
import type { TrafficActivity } from './types';

export type TowerGame = StoryGame & { calendarDay?: number };

export function syncCalendar(game: TowerGame, clock: CalendarClock): TowerGame {
  const target = clock.today();
  if (!Number.isInteger(target) || target > lastCalendarDay) return game;
  if (game.calendarDay === undefined) return { ...game, calendarDay: target };
  let next = game;
  for (let day = game.calendarDay + 1; day <= target; day++) {
    next = { ...reconcileStory({ ...next, day: next.day + 1, done: [] }), calendarDay: day };
  }
  return next;
}

export function completeActivities(game: TowerGame, names: readonly TrafficActivity[]): TowerGame {
  const activities = trafficActivities.filter(({ name }) => names.includes(name) && !game.done.includes(name));
  if (!activities.length) return game;
  return {
    ...game,
    traffic: activities.reduce((traffic, activity) => traffic + activity.traffic, game.traffic),
    done: [...game.done, ...activities.map(({ name }) => name)]
  };
}
