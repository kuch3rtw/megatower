export const menus = [
  { id: 'build', label: 'Строить', icon: '▧' },
  { id: 'traffic', label: 'Отчёт', icon: '↯' },
  { id: 'settings', label: 'Меню', icon: '☰' }
] as const;

export const menuTitles: Record<typeof menus[number]['id'], string> = {
  build: 'Строительство',
  traffic: 'Внешний трафик',
  settings: 'Настройки'
};
