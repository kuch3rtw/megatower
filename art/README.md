# Игровая графика

В проекте лежат готовые ресурсы для запуска игры. Для сборки сайта нужны только зависимости из package-lock.json.

- Лапшичная использует направления 0°, 90°, 180° и 270°. Кадры Рэна хранятся в komachi-chef/crew, их размеры и тайминг подачи задаёт src/pages/lab/ren.json. В komachi-visitors для каждого гостя есть ходьба (0–7), посадка и подъём (8–11), еда (12).
- В каморке, лапшичной, холле, миссии и мастерской игрок использует одну модель `shift/runner.bin`. Охранники используют `shift/sentinel.bin`. Для новых персонажей следуй этому формату геометрии и схеме суставов из [руководства](../docs/MISSION_GUIDE.md). За позы и экипировку отвечает `src/pages/shift/motion.ts`. При отсутствии WebGL 2 те же модели рисует `software-stage.ts`.
- Фон мастерской рендерится из Bench.blend в workshop/bench.webp (1120 × 1000) и workshop/bench-hd.webp (2800 × 2500) для крупных планов и плотных экранов. Положение платформы связано с разметкой #platform в src/pages/workshop/style.css.

Сцены Blender, исходники персонажей, генератор кадров и инструкции для пересборки хранятся отдельно в ../megastack-materials/night-crew относительно корня проекта. Там же сохранены ранние эксперименты operation и depot.

[Порядок сборки и приёмки помещений](../docs/ROOMS.md) · [Техническое руководство по миссии, окружению и персонажам](../docs/MISSION_GUIDE.md)

## Склад и площадка лифта

`python3 tools/mission_art.py warehouse underlay lift` собирает свет, глубину, границы, подложки и бортики склада, площадку и перила лифта в каталоге `ready`. Для рендера нужны архивные исходники, Blender, NumPy и Pillow. В варианте А1 план `rooms.hall` из `architecture.json` задаёт стопки в №09 и высокие укрытия. Генератор использует `sealed` из `tools/warehouse_assets.py`. Поле `top_height` в записи `stock` задаёт высоту верхней тары. В `warehouse.vaultPartition` поле `jambWallStart` задаёт стык низкого бортика с полноразмерными панелями у двери №09. Высота и толщина относятся только к бортику. При изменении стен сверь стык с приёмкой через `blender -b -P tools/receiving_finish.py`. Бортик приёмки и вентиляция собираются отдельно по [руководству миссии](../docs/MISSION_GUIDE.md).

## Каморка Рэна

[Генератор каморки](../tools/quarters.py) использует материалы и ортографическую камеру склада. Запусти из корня проекта в Blender 4.5 LTS команду `blender -b --factory-startup --python-exit-code 1 -P tools/quarters.py`. Для рендера нужен японский шрифт из окружения [shift_scene.py](../tools/shift_scene.py). [Набор мебели](../tools/quarters_kit.py) использует табурет из `komachi_kit.py` с размерами из плана. Створка сейфа поворачивается вокруг `hinge` от 0° до 90° с шагом 11,25°. Для каждого положения и для табурета сохраняй цвет, глубину и границы 384 × 384. Центр камеры табурета совпадает с основанием, центр камеры створки смещён от петли на (−0,43, +0,43, 0). [Отрисовка](../src/pages/home/furniture-view.ts) переводит глубину каждого слоя в систему комнаты.

После проверки перенеси комплект командой `cp /tmp/komachi-stage/{homeStool,locker[0-8],quarters}{.webp,Depth.png,.bounds.json} art/home/`.

Кадр 1600 × 1327 включает пол 5 × 5 и выступающую площадку 1 × 2. Начало пола находится в (736, 527), шаг по осям равен (128, 64) и (−128, 64). Для перестановки мебели меняй [общий план каморки](../src/pages/home/quarters.json). Площадку задаёт `landing` в [плане Komachi](../src/pages/lab/komachi.json). При изменении площадки пересобери вентиляцию. Смещения помещений и движение камеры задаёт [transit.ts](../src/pages/home/transit.ts).

## Вентиляция под Komachi

[План](../src/pages/home/duct.json) задаёт клетки люков в каморке и холле, глубину, радиус поворота, ход кашпо, проём и размеры кадров. [Генератор](../tools/home_duct.py) вычисляет ось канала по порогам Komachi и холла. При переносе люка или изменении стыков пересобери канал. Используй Blender 4.5 LTS и те же материалы и шрифты, что для каморки.

```sh
blender -b --factory-startup --disable-autoexec -t 6 --python-exit-code 1 -P tools/home_duct.py
cp /tmp/komachi-stage/{homeDuct,ventRim,ventGrate,ventPlanter}{.webp,Depth.png,.bounds.json} art/home/
cp /tmp/komachi-stage/homeDuct.anchors.json art/home/
npm run check:rooms
```

До копирования проверь границы кадров и обе лестницы. Канал центрирован между нижними ступенями. Профиль идёт по оси Y, по четверти окружности и по оси X. Генераторы миссии и хаба используют [общую сборку профиля](../tools/duct_kit.py). В `homeDuct.anchors.json` камера Blender сохраняет координаты верхних проёмов и середины дуги. [Тесты стыков](../tests/pages/home/route.test.ts) сравнивают их с проекцией игры и проверяют полный кадр вентиляции.

Игровые слои включают канал, обод, решётку и подвижное кашпо. Глубина канала из `homeDuctDepth.png` используется при отрисовке Рэна и его тени. Для сцены персонажа карта приводится к шагу 192 пикселя на клетку без сглаживания. На повороте проверь перекрытия у внутренней стенки в обе стороны с WebGL и без него. Коснись цветка с каждой стороны, проверь остановку до подхода и обратный сдвиг. При закрытом люке занятой остаётся клетка кашпо, после открытия препятствие переходит на соседнюю клетку. Проверь спуск и подъём в обе стороны и расстояние между кнопками при ширине 320 пикселей.

## Холл

[План холла](../src/pages/home/lobby.json) задаёт размеры пола, проёмы, мебель и проход на восток. Для расширения увеличивай `columns`, сохраняя обе полосы `expansion` свободными от скамьи до правого края. Координаты входа и лифта остаются прежними. Наружная площадка принадлежит лапшичной. Дверь рисуется один раз на стыке, положение створки задаёт `shopOpening`. На стороне зала проверяй видимость гостей и Рэна через `doorVisibility`.

Кадр 2112 × 1583, пол 10 × 5, начало (736, 527). Для генерации нужны те же зависимости, что и для Komachi. После рендера проверь цвет, глубину и границы в `/tmp/komachi-stage` перед установкой комплекта.

```sh
blender -b --factory-startup --disable-autoexec -t 6 --python-exit-code 1 -P tools/lobby.py
cp /tmp/komachi-stage/{lobby.webp,lobbyDepth.png,lobby.bounds.json} art/home/
npm run check:rooms
```

## Лифт A и технический этаж

[План пересадки](../src/pages/home/transfer.json) задаёт кабину, техническую площадку и вырез под складскую платформу. [Генератор](../tools/transfer.py) использует тот же портал из `lobby_kit.py`, что и холл. При изменении портала пересобери также холл. Для вертикального кадра ортографический масштаб считается по высоте. У комплекта створок начало проекции совпадает с `doors.pivot`. Каждая створка движется вдоль оси X. Кабина примыкает к проёму передней кромкой. Поручни и платформа склада берутся из `art/shift` с отношением масштабов 128/96.

```sh
blender -b --factory-startup --disable-autoexec -t 6 --python-exit-code 1 -P tools/transfer.py
cp /tmp/komachi-stage/{liftLeaves,liftCabin,transferDeck}{.webp,Depth.png,.bounds.json} art/home/
```

Проверь перед копированием, что цвет, глубина и границы не обрезаны. В игре проверь обе стороны посадки, закрытие створок, отмену поездки, перила перед ногами, выбор платформы по полу, совпадение Рэна и перил на первом кадре миссии.

## Ночная Komachi

План [komachi.json](../src/pages/lab/komachi.json) общий для игры и Blender. Размеры и ориентацию берём из JSON исходных моделей в art. Сцену собирает [komachi.py](../tools/komachi.py), модели и материалы находятся в [komachi_kit.py](../tools/komachi_kit.py) и [shift_scene.py](../tools/shift_scene.py). Нужны Blender 4.5 LTS, системный японский шрифт W8 и архив исходников рядом с репозиторием в `../megastack-materials/art/komachi-{2099,cold,line,night,service}`.

Из корня проекта после проверки маршрутов запусти

```sh
npm run check:rooms
blender="/Applications/Blender 4.5 LTS.app/Contents/MacOS/Blender"
"$blender" -b --factory-startup --disable-autoexec -t 6 --python-exit-code 1 -P tools/komachi.py -- --kitchen
"$blender" -b --factory-startup --disable-autoexec -t 6 --python-exit-code 1 -P tools/komachi.py
```

Проверь в `/tmp/komachi-stage` цвет, глубину и границы, затем перенеси оба комплекта вместе.

```sh
cp /tmp/komachi-stage/{kitchen,komachi}{.webp,Depth.png,.bounds.json} art/komachi-room/
npm run check:rooms
```

| Сцена | Пол без площадки | Кадр с площадкой | Начало |
|---|---|---|---|
| Кухня (`kitchen`, `stations`) | 5 × 6 | 1728 × 1391 | (864, 527) |
| Гостевой зал (`room`, `furniture`) | 8 × 7 | 2240 × 1647 | (1120, 527) |

Основной пол кухни занимает 5 × 6 клеток. В шестом столбце четыре клетки занимает раздача, две — наружная площадка. В зале двери смещены относительно кухни на один ряд. Проверяй их вместе со стойкой в общей проекции. Для кадра зала сохраняй прозрачность окна выдачи. Игра рисует за ним соседнее помещение с его картой глубины. При изменении общей стойки пересобирай обе сцены.

Три модуля дивана, столы на одного и двоих, билетный автомат, шкафы и калитка собираются в `komachi_kit.py` из `fixtures`. Табуреты и стол на четверых используют существующие модели. Высоты дивана и табурета в `seatHeights` задают верх подушки в Blender и подъём позы гостя относительно `chair_0.json` в игре. Параметр ссылки `?service=morning`, `?service=lunch`, `?service=evening` или `?service=night` позволяет проверить разную загрузку зала. По умолчанию выбран вечер. Это варианты посадки без смены света или игровых часов.

Сборка проверена в Blender 4.5.17 LTS. Глубина в шагах 1/16 от 32. В интерьере запечена мебель. Кадры гостей, повара, еды, работы кухни и створок накладываются отдельно. Глубина каждого кадра шефа и гостей хранится в `komachi-depth`. Одна единица яркости соответствует 1/64 клетки, значение 64 совпадает с опорной точкой фигуры. При сравнении с картой комнаты учитывай подъём на сиденье и зеркальное отражение позы. Для проверки открой главную страницу и пройди через зал в обоих направлениях на home.html.

### Служебные двери и шеф Komachi

Координаты проёма, габариты створки, рамы и точка привязки лежат в `komachi.json`. Обе стороны используют одну модель и общее положение створки из `serviceOpening`. Слой `servicePassage` содержит наружную площадку. Она начинается в `landing`, выступает на `-passage.x` клеток и имеет ширину `serviceDoor.span`. Дальний край совпадает со стеной кухни. Площадка входит в маршрут каморки и рисуется один раз вместе с её полом. Для портретной камеры масштаб задаётся по большей стороне кадра. Между кухней и залом повторно используется площадка на `kitchen.sideLanding` с отдельным оформлением двери и общим для обеих сторон состоянием `diningOpening`. Положение обеих полос, стыки, доступность дверей и обзор гостей проверяет `tests/pages/home/route.test.ts`.

```sh
blender="/Applications/Blender 4.5 LTS.app/Contents/MacOS/Blender"
"$blender" -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/komachi_door.py
"$blender" -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/komachi_door.py -- --dining
"$blender" -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/komachi_chef.py
"$blender" -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/komachi_fridge_depth.py
LAB_URL=http://localhost:5174/shift.html node tools/bake-chef.cjs
LAB_URL=http://localhost:5174/shift.html node tools/bake-chef.cjs --depth
```

Для двух последних команд нужен запущенный Vite, Chrome и доступный из Node пакет Playwright. Подставь локальный порт Vite. Временный `/tmp/komachi-stage/chef.bin` использует формат и суставы Night Crew. Файл `tools/bake-chef.cjs` применяет исходные кухонные позы к новому шефу через рендер персонажей миссии. Положение кистей, посуды и ножа связано с кадрами в `chef.ts` и `room.ts`.

Режим `--depth` использует Node 22.2+ с `zlib.crc32`, буфер глубины программного рендера и исходные `mechanic.bin` и `courier.bin` из `../megastack-materials/night-crew/art/shift/`. При изменении анимаций пересобирай соответствующие цветовые кадры и глубину вместе. Для холодильника Blender считывает `Komachi.blend` из архива и запекает семь положений створки в проекции кухни. Повтори запекание при переносе холодильника или изменении размеров кухни. Перенеси проверенные 39 карт из `/tmp/komachi-stage/depth/` в `art/komachi-depth/`.

Проверь результаты, затем перенеси комплекты `/tmp/komachi-stage/service{Frame,Leaf,Passage}*` и `/tmp/komachi-stage/dining{Frame,Leaf}*` в `art/komachi-room/` и 24 листа `/tmp/komachi-stage/chef/*.webp` в `art/komachi-chef/crew/`. На главной нажми «Начать игру», выйди из каморки на кухню и проверь готовку и выдачу заказа. На home.html проверь обе стороны двери и видимость выхода из кухни за передней дверью зала.

## Заставка меню

План неигровой сцены хранится в `src/pages/home/title-scene.json`. Центр табурета совмещай с точкой `seat` на полу. Используй действующий `art/shift/runner.bin`, табурет Komachi и посуду из `tools/crew_kit.py`. Blender собирает временную модель в `/tmp/komachi-stage`. В Chrome с WebGL 2 скрипт воспроизводит позы через рендерер миссии. Нужны запущенный Vite и доступный из Node пакет Playwright.

```sh
"$blender" -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/title_stall.py
"$blender" -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/title_meal.py
LAB_URL=http://127.0.0.1:5187 node tools/bake-title.cjs
cp /tmp/komachi-stage/titleStall{.webp,Depth.png,.bounds.json} art/home/
cp /tmp/komachi-stage/renMeal{,Start}.webp art/home/
```

При запекании каждого кадра проверяются досягаемость запястий и зазоры между курткой, краем миски и палочками. Визуально проверь контакт лапши со ртом. Переноси цикл и первый кадр вместе. Проверь лапшу, раскрытие экрана, стык цикла и посадку у стойки Komachi. Первый кадр встроен в CSS меню и остаётся при сокращённой анимации. Загрузка цикла не блокирует старт игры.

### Посетитель с К-17

Команда `node tools/komachi-contact.mjs` собирает `art/home/contact.bin` из экспортов Blender. Тело берётся из `../megastack-materials/night-crew/art/shift/mechanic.bin`, кейс на суставе 19 из `art/shift/runner.bin`. В зале позу и освещение рассчитывает тот же рендерер, что у Рэна. Место за столом и клетка разговора заданы в `komachi.json`.

## Сортировка и хранилище №09

Миссия «Без накладной» открывается из главного меню и по `./sorting.html`. План обеих площадок, предметы, сетка, точки стыковки и камеры находятся в `src/pages/shift/sorting/layout.json`. Из корня репозитория в Blender 4.5 LTS выполни

```sh
blender -b --factory-startup --disable-autoexec -t 7 --python-exit-code 1 -P tools/sorting_scene.py
blender -b --factory-startup --disable-autoexec -t 7 --python-exit-code 1 -P tools/sorting_shaft.py
```

Шахта запекается отдельно в `shaft.webp` и `MEGATOWER-Shaft.blend`. Камера фона и масштаб берутся из `shaft` в плане. Стойки продолжают `supports` ниже последнего фланца. Фон рисуется первым в мировых координатах обеих площадок. Он не входит в карты глубины, границы помещений или доступные клетки.

У настила отдельный материал `deck_finish` из `sorting_kit.py`. Стыки и углубления заданы в координатах плиты. Направленная шлифовка меняет блеск. Пятнистое покрытие `mill_finish` оставь на корпусах и балках. При отключении рабочих ламп `work_pool` дежурный свет сохраняет видимость пола, проходов и краёв. Обе площадки и фасад №09 без подвижных слоёв можно запечь через `-- --floors`. Проверь стол, сканер, лифт и приёмник №09 при обоих режимах освещения. После правок только неподвижного света можно запечь одну площадку с аргументами `-- --deck sorting` или `-- --deck vault`. Оба скрипта принимают `--out` после разделителя `--` для записи в другую папку.

Сборка использует `sorting_kit.py`, материалы и проекцию `shift_scene.py`, складской набор `warehouse_assets.py`. В `/tmp/megastack-sorting-restored/` сохраняются упакованный MEGATOWER-Sorting.blend с тремя камерами и движением на кадрах 1–360, обзор overview.webp, границы, обычный и дежурный свет комнат, подвижные слои, фасад и их глубина. Для быстрого обзора добавь к команде `-- --draft`. Для игрового экспорта используй полную команду и после проверки результата скопируй из bash или zsh

```sh
src=/tmp/megastack-sorting-restored
cp "$src"/{parts,sorting.bounds,vault.bounds,vaultFront.bounds}.json "$src"/*Depth.png art/shift/sorting/
cp "$src"/{sorting,sortingDark,vault,vaultDark,vaultFront,vaultFrontDark,carrier,transfer,leaf_1,leaf1,indicator,indicatorLocked,districtcargo,K_17,riser,port_1,port1,cover,optics,opticsPass,opticsReject,dispatch,cctv,cctvLive,tally,tallyLive,turnArm,carriage,jaw_1,jaw1,requestLight}.webp art/shift/sorting/
npm run check:rooms
```

Для пересборки только канала используй `-- --channel`. При этом сохраняются оба настила, две створки `port_1`, `port1`, защита сканера `cover`, каретка `optics` с вариантами индикации `opticsPass` и `opticsReject` и платформа `dispatch` со своими картами глубины. Створки турникета используют один слой `turnArm` с привязкой к `turnstile` общего плана. Каркас поста, панель сканера, корпус рубильника и генератор входят в настил сортировки. Рычаг и его индикатор используют слои `indicator` и `indicatorLocked`. Здесь же запекаются камера выдачи `cctv` и индикатор пульта `tally`. Их варианты `cctvLive` и `tallyLive` отличаются материалом ламп, глубина должна совпадать. Флаг `-- --channel --moving` пропускает настилы. В обоих случаях копируй только произведённые слои и `parts.json` из отдельного каталога `--out`. Уровень роликов, клетки решёток и окно развилки заданы в `line.channel` общего плана.

Положение отдельных деталей при экспорте задаёт `parts.json`. Для рендера детали точка прицеливания камеры поднята на 0,6 клетки. Глубина у каждой камеры кодируется как (расстояние − 32) × 16. При совмещении карт учитывай смещение камеры комнаты. [Загрузчик](../src/pages/shift/sorting/art.ts) добавляет глубину роликов и створок. [Отрисовка груза](../src/pages/sorting/deck.ts) проверяет глубину движущихся кейсов у сканера.

Внутри №09 прямоугольник `rooms.vault.fixtures.inspection`, позиция панели `terminal.panel`, клетка подхода `terminal.approach` и низкие контейнеры `stock` находятся в плане Blender. Тот же план читает симуляция. Остров и наклонный пульт образуют одну модель `inspection_island`. Ниша `recessed_rack` уходит за дальнюю стену. Число секций задаёт длина стены, число ярусов и глубину задаёт `rack`. При замене оборудования внутри контура пересобери `-- --deck vault` и перенеси `vault.webp`, `vaultDark.webp`, `vaultDepth.png`, `vault.bounds.json`. Проверь западную сторону за островом, ряд перед стеллажом и обзор с люка.

Для второго этапа №09 запусти `sorting_scene.py` с `-- --storage --out /tmp/megastack-09-storage`. В отдельном каталоге будут настил №09 с обоими режимами света, глубина и границы, `parts.json`, слои `carriage`, `jaw_1`, `jaw1` и `requestLight` с глубиной. Перенеси в `art/shift/sorting/` эти WebP и PNG, `vault.bounds.json` и `parts.json`. При полной сборке они тоже нужны. Ячейку и постоянные грузы задаёт `rack`, подводящий канал проходит по `line.channel.grates`. В игре используется тот же `K_17`, положение захвата и каретки рассчитывается в `freight.js` по времени операции. Рабочий .blend показывает геометрию механизма. Анимация хранения и выдачи управляется игрой.

Сборка `sorting_scene.py` в Blender 4.5 LTS читает контур хранилища и мостиков из `store` и `bridge` в `src/pages/sorting/layout.json`. Выходы получаются на стыках этих областей с учётом `closedEdges` плана Blender. Передняя группа `vaultFront` включает стены, входные рамы и крышу. Её камера совпадает с камерой `vault`. В рабочем .blend коллекции `vaultFront / envelope` и `vaultFront / lights` по умолчанию скрыты для обзора изнутри. Для отдельной пересборки внешнего вида используй `-- --deck vaultFront`. Переноси вместе `vaultFront.webp`, `vaultFrontDark.webp`, `vaultFrontDepth.png` и `vaultFront.bounds.json`. После изменения контура запеки все три слоя через `-- --floors`. Проверь примыкание крыши в углу, входы над обоими мостиками, просвет над роликами бокового порта и оба люка при движении камеры туда и обратно.

Для персонажей используй готовые сетки `shift/runner.bin`, `shift/sentinel.bin` и `home/contact.bin`. Последняя содержит механика и используется для оператора без предмета в руке. Посадка согласована с верхней плоскостью табурета в `sorting_kit.stool` на высоте 0,755 клетки.
