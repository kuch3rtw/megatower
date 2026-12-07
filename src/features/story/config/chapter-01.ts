import type { Chapter } from '../../../entities/story';

export type ChapterFact = 'ramen-built' | 'ramen-equipped' | 'first-customer-served' | 'ramen-visited' | 'ramen-capacity';
export type StoryUnlock = 'build-ramen' | 'ramen-furniture' | 'open-ramen' | 'expand-ramen';

export const chapter01: Chapter<ChapterFact, StoryUnlock> = {
  id: 'CH01',
  title: 'С чего-то надо начинать',
  characters: {
    PLAYER: { name: 'Ты', initials: 'Т' },
    FRIEND: { name: 'Друг', initials: 'Д' }
  },
  objectives: {
    'build-ramen': {
      title: 'С чего-то надо начинать',
      description: 'В меню строительства выбери лапшичную и подтверди стройку на стартовой клетке.',
      goal: 'ramen-built'
    },
    'equip-ramen': {
      title: 'Подготовка к открытию',
      description: 'В списке заведений открой лапшичную, выбери «Мебель» и поставь кабинку. Для первой планировки поверни её на 90° и поставь у свободной стены напротив стойки.',
      goal: 'ramen-equipped'
    },
    'first-customer': {
      title: 'Первый клиент',
      description: 'В «Отчёте» нажми «Впустить первого гостя» и дождись оплаты.',
      goal: 'first-customer-served'
    },
    'serve-ramen': {
      title: 'Первые гости',
      description: 'Открывай «Отчёт» и впускай следующих гостей.',
      goal: 'ramen-visited'
    },
    'expand-ramen': {
      title: 'Место найдётся',
      description: 'Добавь посадочное место. Одну кабинку оплатит задание. При необходимости расширь лапшичную на соседнюю клетку.',
      goal: 'ramen-capacity'
    }
  },
  scenes: [
    {
      id: 'CH01-01',
      when: [],
      lines: [
        { character: 'FRIEND', text: "Ну вот. Смотри. Теперь я землевладелец." },
        { character: 'PLAYER', text: "И сколько за это дают?" },
        { character: 'FRIEND', text: "Нисколько. Три недели пытаюсь продать." },
        { character: 'PLAYER', text: "А фиксер?" },
        { character: 'FRIEND', text: "Сказал, что мы в расчёте. Больше трубку не берёт." },
        { character: 'PLAYER', text: "И что собираешься делать?" },
        { character: 'FRIEND', text: "Не знаю. На последние эдди купил продукты. На пару недель хватит." },
        { character: 'PLAYER', text: "Ты всё ещё готовишь?" },
        { character: 'FRIEND', text: "А куда деваться? Слушай… Может, здесь лапшичную открыть?" },
        { character: 'PLAYER', text: "Лапшичную?" },
        { character: 'FRIEND', text: "Ну да. Ты же помнишь, как я готовил." },
        { character: 'PLAYER', text: "Помню. Давай прикинем, во сколько нам это обойдётся." }
      ],
      effects: [
        { type: 'unlock', id: 'build-ramen' },
        { type: 'objective', id: 'build-ramen' }
      ]
    },
    {
      id: 'CH01-02',
      when: ['ramen-built'],
      lines: [
        { character: 'FRIEND', text: "Знаешь, а выглядит не так паршиво, как я представлял." },
        { character: 'PLAYER', text: "Это пока четыре стены." },
        { character: 'FRIEND', text: "Мои четыре стены. Уже неплохо." },
        { character: 'PLAYER', text: "Что тебе нужно для работы?" },
        { character: 'FRIEND', text: "Плита, холодильник, стойка. Ну и чтобы людям было куда сесть. Остальное потом докупим." }
      ],
      effects: [
        { type: 'unlock', id: 'ramen-furniture' },
        { type: 'objective', id: 'equip-ramen' }
      ]
    },
    {
      id: 'CH01-03',
      when: ['ramen-equipped'],
      lines: [
        { character: 'FRIEND', text: "Ну что, открываемся?" },
        { character: 'PLAYER', text: "Всё готово?" },
        { character: 'FRIEND', text: "Вроде бы. Чёрт, перед контрактами я меньше нервничал." },
        { character: 'PLAYER', text: "Здесь в тебя хотя бы стрелять не должны." },
        { character: 'FRIEND', text: "Это Найт-Сити. Не зарекайся." }
      ],
      effects: [
        { type: 'unlock', id: 'open-ramen' },
        { type: 'objective', id: 'first-customer' }
      ]
    },
    {
      id: 'CH01-04',
      when: ['first-customer-served'],
      lines: [
        { character: 'FRIEND', text: "Видел? Он всё съел." },
        { character: 'PLAYER', text: "Видел." },
        { character: 'FRIEND', text: "И заплатил." },
        { character: 'PLAYER', text: "Обычно так это и работает." },
        { character: 'FRIEND', text: "Первые эдди за полгода, которые я заработал сам. Непривычно даже." },
        { character: 'PLAYER', text: "Привыкай." }
      ],
      effects: [
        { type: 'complete-objective' },
        { type: 'objective', id: 'serve-ramen' }
      ]
    },
    {
      id: 'CH01-05',
      when: ['ramen-visited'],
      skipWhen: ['ramen-capacity'],
      lines: [
        { character: 'FRIEND', text: 'Слушай, сегодня опять несколько человек ушли. Сесть негде.' },
        { character: 'PLAYER', text: 'Не думал, что здесь вообще будет очередь.' },
        { character: 'FRIEND', text: 'Я тоже. Может, добавим ещё пару столиков?' },
        { character: 'PLAYER', text: 'Посмотрю, что можно сделать.' }
      ],
      effects: [
        { type: 'unlock', id: 'expand-ramen' },
        { type: 'objective', id: 'expand-ramen' }
      ]
    }
  ]
};
