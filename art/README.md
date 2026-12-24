# Игровая графика

В проекте лежат готовые ресурсы для запуска игры. Для сборки сайта нужны только зависимости из package-lock.json.

- Лапшичная использует направления 0°, 90°, 180° и 270°. Кадры Рэна хранятся в komachi-chef/crew, их размеры и тайминг подачи задаёт src/pages/lab/ren.json. В komachi-visitors для каждого гостя есть ходьба (0–7), посадка и подъём (8–11), еда (12).
- В каморке, лапшичной, холле, миссии и мастерской игрок использует одну модель `shift/runner.bin`. Охранники используют `shift/sentinel.bin`. Для новых персонажей следуй этому формату геометрии и схеме суставов из [руководства](../docs/MISSION_GUIDE.md). За позы и экипировку отвечает `src/pages/shift/motion.ts`. При отсутствии WebGL 2 те же модели рисует `software-stage.ts`.
- Фон мастерской рендерится из Bench.blend в workshop/bench.webp (1120 × 1000) и workshop/bench-hd.webp (2800 × 2500) для крупных планов и плотных экранов. Положение платформы связано с разметкой #platform в src/pages/workshop/style.css.

Сцены Blender, исходники персонажей, генератор кадров и инструкции для пересборки хранятся отдельно в ../megastack-materials/night-crew относительно корня проекта. Там же сохранены ранние эксперименты operation и depot.

[Порядок сборки и приёмки помещений](../docs/ROOMS.md) · [Техническое руководство по миссии, окружению и персонажам](../docs/MISSION_GUIDE.md)

## Каморка Рэна

[Генератор каморки](../tools/quarters.py) использует материалы и ортографическую камеру склада. Запусти из корня проекта в Blender 4.5 LTS команду `blender -b --factory-startup --python-exit-code 1 -P tools/quarters.py`. Результат сохраняется в `art/home/quarters.webp`. Для рендера нужен японский шрифт из окружения [shift_scene.py](../tools/shift_scene.py).

Рендер размером 1344 × 1200 совмещён с полом 5 × 4 в проекции Komachi. Начало пола находится в (608, 527), шаг по осям равен (128, 64) и (−128, 64). При перестановке мебели обнови занятые клетки в [route.ts](../src/pages/home/route.ts). Смещения помещений и движение камеры задаёт [transit.ts](../src/pages/home/transit.ts). Оба прохода имеют ширину две клетки и глубину одну клетку.

## Холл

[План холла](../src/pages/home/lobby.json) задаёт размеры пола, проёмы, мебель и проход на восток. Для расширения увеличивай `columns`, сохраняя обе полосы `expansion` свободными от скамьи до правого края. Координаты входа и лифта остаются прежними. Наружная площадка принадлежит лапшичной. Дверь рисуется один раз на стыке, положение створки задаёт `shopOpening`. На стороне зала проверяй видимость гостей и Рэна через `doorVisibility`.

Кадр 2112 × 1583, пол 10 × 5, начало (736, 527). Для генерации нужны те же зависимости, что и для Komachi. После рендера проверь цвет, глубину и границы в `/tmp/komachi-stage` перед установкой комплекта.

```sh
blender -b --factory-startup --disable-autoexec -t 6 --python-exit-code 1 -P tools/lobby.py
cp /tmp/komachi-stage/{lobby.webp,lobbyDepth.png,lobby.bounds.json} art/home/
npm run check:rooms
```

## Ночная Komachi

План [komachi.json](../src/pages/lab/komachi.json) общий для игры и Blender. Размеры и ориентацию берём из JSON исходных моделей в art. Сцену собирает [komachi.py](../tools/komachi.py), модели и материалы находятся в [komachi_kit.py](../tools/komachi_kit.py) и [shift_scene.py](../tools/shift_scene.py). Нужны Blender 4.5 LTS, системный японский шрифт W8 и архив исходников рядом с репозиторием в `../megastack-materials/art/komachi-{2099,cold,line,night,service}`.

Из корня проекта после проверки маршрутов запусти

```sh
npm run check:rooms
"/Applications/Blender 4.5 LTS.app/Contents/MacOS/Blender" -b --factory-startup --disable-autoexec -t 6 --python-exit-code 1 -P tools/komachi.py
```

Проверь в `/tmp/komachi-stage` цвет, глубину и границы, затем перенеси комплект вместе.

```sh
cp /tmp/komachi-stage/{komachi.webp,komachiDepth.png,komachi.bounds.json} art/komachi-room/
npm run check:rooms
```

Кадр 2624 × 1839, сетка 9 × 10 с наружной площадкой в последнем ряду, начало (1376, 527), глубина в шагах 1/16 от 32. В интерьере запечена мебель. Кадры гостей, повара, еды, работы кухни и створок накладываются отдельно. Старые изображения оборудования служат масками перекрытий для рук и утвари повара. Для проверки открой главную страницу и пройди через зал в обоих направлениях на home.html.

### Дверь каморки и шеф Komachi

Координаты проёма, габариты створки, рамы и точка привязки лежат в `komachi.json`. Обе стороны используют одну модель и общее положение створки из `serviceOpening`. Слой `servicePassage` содержит наружную площадку. Она начинается в `landing`, выступает на `-passage.x` клеток и имеет ширину `serviceDoor.span`. Дальний край совпадает со стеной кухни. Площадка входит в маршрут каморки и рисуется один раз вместе с её полом. Для портретной камеры масштаб задаётся по большей стороне кадра. Ширину прохода и пересечения с полками проверяет `tests/pages/home/route.test.ts`.

```sh
blender="/Applications/Blender 4.5 LTS.app/Contents/MacOS/Blender"
"$blender" -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/komachi_door.py
"$blender" -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/komachi_chef.py
LAB_URL=http://localhost:5174/shift.html node tools/bake-chef.cjs
```

Для последней команды нужен запущенный Vite, Chrome и доступный из Node пакет Playwright. Подставь локальный порт Vite. Временный `/tmp/komachi-stage/chef.bin` использует формат и суставы Night Crew. Файл `tools/bake-chef.cjs` применяет исходные кухонные позы к новому шефу через рендер персонажей миссии. Положение кистей, посуды и ножа связано с кадрами в `chef.ts` и `room.ts`.

Проверь результаты, затем перенеси девять файлов `/tmp/komachi-stage/service{Frame,Leaf,Passage}*` в `art/komachi-room/` и 24 листа `/tmp/komachi-stage/chef/*.webp` в `art/komachi-chef/crew/`. На главной проверь готовку и выдачу заказа. На home.html проверь обе стороны двери и перекрытие нижнего косяка рабочим столом.
