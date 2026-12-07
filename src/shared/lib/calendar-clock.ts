const dayMs = 86_400_000;

export type CalendarClock = { today: () => number };

export const realClock: CalendarClock = {
  today() {
    const now = new Date();
    return parseCalendarDate(
      [String(now.getFullYear()).padStart(4, '0'), String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0')].join('-')
    );
  }
};

export function debugClock(day: number): CalendarClock {
  return { today: () => day };
}

// Use UTC only to number civil dates, so daylight saving never changes the length of a step.
export function parseCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const day = Date.parse(value) / dayMs;
  return Number.isInteger(day) && formatCalendarDate(day) === value ? day : NaN;
}

export function formatCalendarDate(day: number) {
  return new Date(day * dayMs).toISOString().slice(0, 10);
}

export const lastCalendarDay = parseCalendarDate('9999-12-31');
