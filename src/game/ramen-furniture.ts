export const ramenFurniture = {
  counter: { name: 'Кухонная стойка', size: [2, 3], serviceSpots: 3, required: true },
  booth: { name: 'Кабинка', size: [2, 2], serviceSpots: 2 },
  communalTable: { name: 'Общий стол', size: [3, 1], stoolSlots: 3 },
  stool: { name: 'Табурет', size: [1, 1], serviceSpots: 1, requires: 'communalTable' },
  planter: { name: 'Кашпо', size: [1, 1], serviceSpots: 0 }
} as const;
