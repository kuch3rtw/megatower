import { useState } from 'react';
import { Button } from '../../shared/ui/Button';
import {
  fixtures, type InteractionId, bayFootprint, bayMin, bayMax, receivingOrigin, receivingFloor,
  receivingDoor, steam, pt, fixed, relay, ventilation, onFloor, clear, firstCell, lastCell,
  type Point, type Game, architecture, hall as warehouseLayout, bay as receivingLayout,
  type Room as UpperRoom,
} from '../../entities/shift';
const { warehouse } = architecture;

export type Room = UpperRoom | 'vent';

// Rotate the shared grid a quarter turn to fit both floors across a phone.
export function planPoint(p: Point, room: Room) {
  const x = p.x + (room === 'bay' ? receivingOrigin.x : 0);
  const y = p.y + (room === 'bay' ? receivingOrigin.y : 0);
  return pt(180 - y*20, 72 + x*20);
}

function floorPlan(g: Game, room: UpperRoom, selected: boolean) {
  const bay = room === 'bay';
  const lo = bay ? bayMin : firstCell, hi = bay ? bayMax : lastCell;
  const color = bay ? '#2b5960' : '#314962';
  const tiles = [];
  for (let x=lo; x<=hi; x++) for (let y=lo; y<=hi; y++) {
    const p = pt(x,y);
    // Include the cabinet backs, desk and wall fixtures outside the walkable grid.
    const wall = (x === 0 && y >= 1 && y <= 7) ||
      (x > warehouse.vaultRight && x < warehouse.hallRight && y === warehouse.hallBack + .5);
    if (bay ? !bayFootprint(p) : !onFloor(p) && !wall) continue;
    const q = planPoint(p, room);
    const open = bay ? receivingFloor(p) : clear(g,p);
    tiles.push(<rect key={x + "," + y} x={q.x-10} y={q.y-10} width="20" height="20" fill={open ? color : '#0a1722'} stroke="#577586" strokeWidth=".8"/>);
  }
  return <g data-room={room} opacity={selected ? 1 : .68}>{tiles}</g>;
}

function ventPlan() {
  return ventilation.tiles.map(tile => {
    const {x,y} = planPoint(tile, 'vent');
    return <rect key={x + "," + y} x={x-10} y={y-10} width="20" height="20" fill="#21505b" stroke="#80b8c2"/>;
  });
}

function upperPlan(g: Game, selected: UpperRoom) {
  let duct;
  if (g.ventilation.ductKnown) {
    const links = ventilation.tiles.flatMap(p => [pt(p.x+1,p.y),pt(p.x,p.y+1)]
      .filter(q => ventilation.open(q)).map(q => {
        const a = planPoint(p,'hall'), b = planPoint(q,'hall');
        return `M${a.x} ${a.y}L${b.x} ${b.y}`;
      })).join(' ');
    const cable = planPoint(relay.wires, 'hall');
    duct = <g pointerEvents="none">
      <path d={links} stroke="#79efda" strokeWidth="3" strokeDasharray="4 5"/>
      <rect x={cable.x-5} y={cable.y-5} width="10" height="10" stroke="#051929"
        fill={g.security.circuit === 'off' ? '#738793' : '#fc8842'}/>
      <text x={cable.x} y={cable.y-9} textAnchor="middle" fill="#d2fff5" fontSize="12">B1</text>
    </g>;
  }
  const hall = planPoint(receivingDoor.hall,'hall'), bay = planPoint(receivingDoor.room,'bay');
  const jets = planPoint(pt(steam.x,steam.to),'bay');
  const rails = ([['hall', warehouseLayout], ['bay', receivingLayout]] as const).map(([room, layout]) => {
    if (!layout.rail) return '';
    const [a,b] = layout.rail.ends.map(p => planPoint(p, room));
    return `M${a.x} ${a.y}L${b.x} ${b.y}`;
  }).join(' ');
  const vault = planPoint(fixed.door, 'hall');
  const left = planPoint(pt(warehouse.vaultLeft,warehouse.vaultBack),'hall');
  const joint = planPoint(pt(warehouse.vaultRight,warehouse.vaultBack),'hall');
  const corner = planPoint(pt(warehouse.vaultRight,warehouse.hallBack),'hall');
  return <>
    {floorPlan(g, 'hall', selected === 'hall')}
    {floorPlan(g, 'bay', selected === 'bay')}
    {duct}
    <g pointerEvents="none">
    <path d={`M${vault.x} ${left.y} H${left.x} V${joint.y} H${corner.x} V${corner.y+80}`} stroke="#a8bdca" fill="none" strokeWidth="2"/>
    <path d={`M${vault.x} ${left.y}V${vault.y-10}m0 20V${joint.y}`} stroke="#a8bdca" strokeWidth="3"/>
    <path d={`M${vault.x} ${vault.y-10}v20`} stroke={g.vault.open ? '#79efda' : '#f2bc62'} strokeWidth="5"/>
    <path d={`M${jets.x} ${jets.y}h${(steam.to-steam.from)*20}`} stroke="#a4ecff" strokeWidth={g.bay.steamLeft ? 7 : 3} strokeDasharray="5 3"/>
    <path d={rails} stroke="#ffc46a" strokeWidth="4"/>
    <path d={`M${hall.x} ${hall.y}H${bay.x}`} stroke="#f2bc62" strokeWidth="16"/>
    <text x={(hall.x+bay.x)/2} y={hall.y+5} fill="#231c11" fontSize="15" fontWeight="800" textAnchor="middle">10</text>
    <text x="12" y="46" fill="#a2c6ed">СКЛАД</text><text x="369" y="76" textAnchor="end" fill="#82e2d6">ПРИЁМКА</text>
    </g>
  </>;
}

export function MissionMap({ game: g, selected, select }: {
  game: Game;
  selected: Room;
  select: (room: Room) => void;
}) {
  function panel(id: InteractionId, hint: string, detail: string, name = fixtures[id].def.label) {
    const f = fixtures[id];
    const delay = Math.ceil(f.def.cooldown?.(g) ?? 0);
    const status = delay ? `Повтор через ${delay} с` : hint;
    return { p: f.def.at(g), name, hint: status, detail: f.ready(g) ? detail : status };
  }
  const below = selected === 'vent';
  const stops = below ? [
    { p: relay.exit, name: 'Лестница 09', hint: 'На склад', detail: 'Выход под бочкой на складе' },
    { p: relay.tools, name: 'Инструменты', hint: g.devices.toolsEmpty ? 'Ящик пуст' : 'Запасная гайка', detail: 'Ещё один бросок для отвлечения охраны' },
    { p: relay.wires, name: 'Кабель К-17', hint: g.security.circuit === 'off' ? 'Перерезан' : 'Питание лазеров', detail: 'Отключает лазеры до конца вылазки' },
    { p: relay.valve, name: 'Вентиль', hint: g.devices.steamPrimed ? 'Пар готов' : 'Подготовить пар', detail: 'Пар пойдёт при выходе в приёмку' },
    { p: relay.monitor, name: 'Монитор', hint: g.devices.monitorOn ? 'Включён' : 'Обзор люков', detail: 'Красный огонь предупреждает об охране' },
    { p: relay.duct, name: 'Лестница 10', hint: 'В приёмку', detail: 'Выход за ящиками у левой стены' },
  ] : selected === 'bay' ? [
    panel('purge', 'Пар на 8 с', 'Скрывает подход к коробу на 8 с'),
    panel('relay', g.bay.radioCut ? 'Связь отключена' : 'Заглушить рации', 'Блокирует вызов из другой комнаты'),
    panel('cabinet', g.bay.cabinet.empty ? 'Пусто' : g.vault.hasCard ? 'Пропуск уже есть' : 'Запасной пропуск',
      'За стеклом пропуск от хранилища'),
    panel('cache', g.bay.cacheEmpty ? 'Пусто' : '«Последний шанс»', 'Даёт ещё один заряд до конца вылазки'),
    panel('belt', 'Отвлечь охрану', 'Вызывает патрульного к лифту', 'Пульт отгрузки'),
    { p: pt(2,0), name: 'Конвейер', hint: 'Укрытие за грузом', detail: 'Посылка закрывает обзор охраннику' },
  ] : [
    { p: fixed.lift, name: 'Лифт', hint: 'Вход и эвакуация', detail: 'Вернись сюда с кейсом К-17' },
    { p: fixed.case, name: 'Хранилище', hint: 'Место выдачи К-17', detail: 'Перед входом отключи датчики' },
    { p: fixed.door, name: 'Дверь 09', hint: 'Сканер пропуска', detail: 'Пропуск есть у патрульного и в приёмке' },
    { p: fixed.computer, name: 'Компьютер', hint: 'Диагностика', detail: 'Отключает лазеры на 8 с' },
    { p: fixed.tunnel, name: 'Лаз', hint: 'Под стеллажом', detail: 'Внутри можно затаиться и развернуться' },
    { p: fixed.service, name: 'Лестница', hint: 'Спуск в вентиляцию',
      detail: g.ventilation.ductKnown ? 'Вентиляция до приёмки · Кабель К-17' : 'Внизу можно отключить датчики' },
  ];
  if (selected === 'bay' && g.ventilation.ductKnown)
    stops.push(panel('duct', 'За ящиками', 'Спуск в вентиляцию под складом', 'Сервисный лаз'));
  const playerHere = g.started && g.ventilation.inside === below;
  const title = below ? 'Вентиляция B1 между складом и приёмкой'
    : 'Склад слева, приёмка справа. Между ними дверь 10' + (g.ventilation.ductKnown ? ' и сервисный лаз' : '');
  const [picked, setPicked] = useState<number>();
  const toggle = (index: number) => setPicked(picked === index ? undefined : index);
  function actor(p: Point, room: Room, color: string, key: number) {
    const { x, y } = planPoint(p, room);
    return <circle key={key} cx={x + 6} cy={y - 6} r="5.5" fill={color} stroke="#09111a" strokeWidth="2" />;
  }
  return <div>
    <svg viewBox={below ? '0 -12 340 251' : '-18 0 398 310'} role="img" aria-label={title} className="plan"
      onClick={event => {
        const room = (event.target as Element).closest('[data-room]')?.getAttribute('data-room');
        if (room === 'hall' || room === 'bay') select(room);
      }}>
      {below ? ventPlan() : upperPlan(g, selected)}
      {stops.map((stop, i) => {
        const { x, y } = planPoint(stop.p, selected);
        return <g key={i} data-stop={i} pointerEvents="all" className={picked === i ? 'picked' : undefined}
          onClick={() => toggle(i)}>
          <circle cx={x} cy={y} r="11" fill="#79efda" stroke="#092636" strokeWidth="2" />
          <text x={x} y={y + 5} textAnchor="middle" fill="#092636" fontSize="14" fontWeight="800">{i + 1}</text>
        </g>;
      })}
      {playerHere && actor(g.player.pos, below ? 'vent' : g.door10.inside ? 'bay' : 'hall', '#fff', -1)}
      {!below && g.guards.map((npc, i) => actor(npc.pos, npc.inside ? 'bay' : 'hall', '#ff715e', i))}
    </svg>
    <div className="key">
      {below ? 'B1 · Сервисный канал' : <>
        <span>Преграды</span><span>Перила</span><span className="door">Дверь 10</span><span className="enemy">Охрана</span>
      </>}
      {playerHere && <span className="runner">Рэн</span>}
    </div>
    <ol className="places">{stops.map((stop, i) =>
      <li key={i}>
        <Button data-stop={i} pressed={picked === i} className={picked === i ? 'picked' : undefined} onClick={() => toggle(i)}>
          <b>{stop.name}</b><small>{picked === i ? stop.detail : stop.hint}</small>
        </Button>
      </li>)}
    </ol>
  </div>;
}
