const icons = {
  power: 'M14 2 4 14h7l-1 8 10-13h-7z',
  terminal: 'M3 4h18v13H3zM12 17v4m-5 0h10M7 9l2 2-2 2m5 0h4',
  parcel: 'M3 8h18v13H3zM8 8V4h8v4M3 13h18m-9-1v3',
  climb: 'M3 17V9q0-5 5-5h7q5 0 5 5v4m-4-4 4 4 3-4M7 13h6m-3 0v8',
  vent: 'M3 4h12v16H3zM6 8h5m-5 4h15m-4-4 4 4-4 4M6 16h5',
  lift: 'M4 21V4h16v17M12 4v17M2 21h20',
  blink: 'M3 5l7 7-7 7m9-14 7 7-7 7',
  magnet: 'M4 13V4h5v9a3 3 0 0 0 6 0V4h5v9a8 8 0 0 1-16 0M4 8h5m6 0h5',
  optic: 'M2 12Q12 -3 22 12Q12 27 2 12ZM8.5 12a3.5 3.5 0 1 1 7 0a3.5 3.5 0 1 1 -7 0',
  chance: 'M11 3a9 9 0 1 0 9.5 12M14 2l-5 10h5l-2 8 8-12h-6z',
  armor: 'M12 2l8.4 3v6q0 6-8.4 11Q3.6 17 3.6 11V5zM12 6v11',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  quiet: 'M4 12Q0 3 6 3q4 0 3 9zM5 15h4v3H6zM15 15q-2-9 3-9t2 9zM15 18h4l-1 3h-3z',
  help: 'M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0M9 9q0-2.7 3-2.7t3 2.7c0 2-3 2-3 4.5M12 17v.3',
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
  muted: 'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
  sound: 'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12',
  close: 'M6 6l12 12M6 18 18 6',
  zoom: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  minus: 'M5 12h14',
  pause: 'M8 5v14m8-14v14',
  play: 'M6 4v16l13-8z',
  heart: 'M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5z',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
};
type Icon = keyof typeof icons;
export const iconPath = (id: Icon) => icons[id];
export const svg = (id: Icon) =>
  `<svg viewBox="0 0 24 24" fill="${
    id === 'heart' ? 'currentColor' : 'none'
  }" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${
    icons[id]
  }"/></svg>`;
export const hints = {
  magnet: 'Притяни кейс сквозь перила, закрой дверь №09 или потяни тележку на себя. Перезарядка 5,3 с.',
  blink: 'Переместись в видимую точку за перилами или через проход. Перезарядка 6,7 с.',
  optic: 'Показывает предметы, радиус шума шагов и прогноз маршрута патруля на 8 секунд.',
  chance: 'Один раз за вылазку срывает прицел. У тебя 1,2 с, чтобы спрятаться. Шаги по-прежнему слышны.',
  armor: 'Поглощает одно попадание. Для каждой попытки можно выбрать заново.',
};

export function ShiftIcon({ name }: { name: Icon }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill={name === 'heart' ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  );
}
