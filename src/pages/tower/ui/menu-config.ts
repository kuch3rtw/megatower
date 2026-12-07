export const menus = [
  { id: 'build', label: 'Строить', icon: '▧' },
  { id: 'traffic', label: 'Отчёт', icon: '↯' },
  { id: 'venues', label: 'Заведения', icon: '▤' },
  { id: 'settings', label: 'Меню', icon: '☰' }
] as const;

export const menuTitles: Record<typeof menus[number]['id'], string> = {
  build: 'Строительство',
  traffic: 'Внешний трафик',
  venues: 'Заведения',
  settings: 'Настройки'
};
