import type { Mod, Point } from '../../../entities/shift';

export const fmt = (n: number) =>
  [Math.floor(n / 60), Math.floor(n) % 60].map((k) => String(k).padStart(2, '0')).join(':');
const key = 'megatower.shift';
export type Run = {
  time: number;
  won: boolean;
  loadout: Mod[];
  armor: boolean;
  seen: number;
  used: string[];
  trail: Point[];
  cargo: boolean;
  rating?: string;
};

export function saveGuide(on: boolean) {
  try {
    localStorage.setItem(key + '.guide', String(on));
  } catch {}
}

export function saveHistory(runs: Run[]) {
  try {
    localStorage.setItem(key, JSON.stringify(runs));
    return true;
  } catch {
    return false;
  }
}

export function loadHistory() {
  let runs: Run[] = [];
  let guide = true;
  try {
    // Older saves have no timestamps. Keep each list in order, newest build first.
    const stored = localStorage.getItem(key);
    if (stored !== null) {
      const current = JSON.parse(stored);
      if (Array.isArray(current)) runs = current.slice(0, 20);
    }
    let preference = localStorage.getItem(key + '.guide');
    for (const suffix of ['02c', '02b', '02a', '01c', '01b', '01a', '1']) {
      const old = key + '.' + suffix;
      preference ??= localStorage.getItem(old + '.guide');
      if (stored === null && runs.length < 20) {
        try {
          const previous = JSON.parse(localStorage.getItem(old) ?? '[]');
          if (Array.isArray(previous)) runs.push(...previous.slice(0, 20 - runs.length));
        } catch {}
      }
    }
    guide = preference !== 'false';
  } catch {}
  return { runs, guide };
}
