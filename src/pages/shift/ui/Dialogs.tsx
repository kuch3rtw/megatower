import { useState, type ReactNode } from 'react';
import { gear, ShiftIcon, type Game, type Point } from '../../../entities/shift';
import { Button } from '../../../shared/ui/Button';
import { createSnapshot } from '../../../shared/lib/snapshot';
import { MissionMap, type Room } from '../missionMap';
import { fmt, type Run } from '../api/history';
import { Help } from './Help';

export const mapRooms = {
  hall: ['Склад', 'на складе'],
  bay: ['Приёмка', 'в приёмке'],
  vent: ['Вентиляция', 'в вентиляции'],
} as const;
export type Practice = Room | 'descent';

type Actions = {
  dismiss: () => void;
  reset: (start: boolean, room?: Practice) => void;
  compare: (trail: Point[]) => void;
  previous?: Point[];
};
export type Screen =
  | { kind: 'map'; game: Game; canStart: boolean }
  | { kind: 'help'; guide: boolean; toggle: () => void }
  | { kind: 'history'; runs: Run[] }
  | { kind: 'practice'; room: Practice; reason: string }
  | { kind: 'result'; run: Run; last?: Run; message: string; rate: (rating?: string) => void; history: () => void };

export const dialogView = createSnapshot<{ title: string; screen?: Screen; actions?: Actions }>({ title: '' });

function Layout({ children, buttons }: { children: ReactNode; buttons: ReactNode }) {
  return <><div id="body">{children}</div><div id="actions">{buttons}</div></>;
}

function MapPanel({ game, canStart, actions }: Extract<Screen, { kind: 'map' }> & { actions: Actions }) {
  const [room, select] = useState<Room>(game.ventilation.inside ? 'vent' : game.door10.inside ? 'bay' : 'hall');
  return (
    <Layout buttons={<>
      <Button variant="primary" onClick={() => canStart ? actions.reset(true, room) : actions.dismiss()}>
        {canStart ? 'Начать ' + mapRooms[room][1] : 'Продолжить'}
      </Button>
      {canStart && room === 'vent' && <Button onClick={() => actions.reset(true, 'descent')}>Проверить спуск со склада</Button>}
      {canStart && <small>Тестовая попытка без записи в историю</small>}
    </>}>
      <div className="room-choice">
        {(Object.keys(mapRooms) as Room[]).map(id => id === 'vent' && !canStart && !game.ventilation.ductKnown ? null :
          <Button key={id} data-room={id} pressed={room === id} onClick={() => select(id)}>{mapRooms[id][0]}</Button>)}
      </div>
      <MissionMap key={room} game={game} selected={room} select={select} />
    </Layout>
  );
}

function Attempt({ run, actions }: { run: Run; actions?: Actions }) {
  return (
    <div className="attempt">
      <div className="row">
        <strong className={run.won ? 'ok' : ''}>{fmt(run.time)} · {run.won ? 'Успех' : 'Провал'}</strong>
        {actions && <Button onClick={() => actions.compare(run.trail)}>
          {actions.previous === run.trail ? 'Убрать путь' : 'Показать путь'}
        </Button>}
      </div>
      <p>{run.loadout.map(id => gear[id]).join(' + ') || 'Без имплантов'}{run.armor && ' · броня'} · обнаружений {run.seen}</p>
      <p>{run.used.join(' / ') || 'Только движение'}</p>
      {run.rating && <p>Впечатление · {run.rating}</p>}
    </div>
  );
}

function Rating({ rate }: { rate: (value?: string) => void }) {
  const [value, setValue] = useState<string>();
  return <section className="rating">
    <p>Как тебе эта попытка?</p>
    {['Скучно', 'Нормально', 'Затянуло'].map(name =>
      <Button key={name} pressed={value === name} onClick={() => {
        const next = value === name ? undefined : name;
        setValue(next);
        rate(next);
      }}>{name}</Button>)}
  </section>;
}

function Content({ screen, actions }: { screen: Screen; actions: Actions }) {
  const { dismiss, reset } = actions;
  switch (screen.kind) {
    case 'map': return <MapPanel {...screen} actions={actions} />;
    case 'help': return (
      <Layout buttons={<Button variant="primary" onClick={dismiss}>Понятно</Button>}>
        <Button onClick={screen.toggle}>{screen.guide ? 'Отключить' : 'Включить'} обучение в полном режиме</Button>
        <Help />
      </Layout>
    );
    case 'history': return (
      <Layout buttons={<Button onClick={dismiss}>Назад</Button>}>
        <p>{screen.runs.length
          ? 'Последние 20 исходов на этом устройстве. Наложи маршрут на склад и попробуй пройти иначе.'
          : 'Здесь появятся пройденные и проваленные вылазки. Попробуй сравнить разные наборы имплантов.'}</p>
        {screen.runs.map((run, i) => <Attempt key={i} run={run} actions={actions} />)}
      </Layout>
    );
    case 'practice': return (
      <Layout buttons={<>
        <Button variant="primary" onClick={() => reset(true, screen.room)}>
          {screen.room === 'descent' ? 'Повторить спуск' : 'Повторить ' + mapRooms[screen.room][1]}
        </Button>
        <Button onClick={() => reset(false)}>К началу</Button>
      </>}>{screen.reason}</Layout>
    );
    case 'result': {
      const { run, last } = screen;
      const stars = Number(run.cargo) + Number(run.won) + Number(run.won && !run.seen);
      return (
        <Layout buttons={<>
          <Button variant="primary" onClick={() => reset(true)}>Ещё раз</Button>
          <Button onClick={() => location.assign('./workshop.html')}>В мастерскую</Button>
          <Button onClick={screen.history}>История попыток</Button>
        </>}>
          <div className="stars">{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</div>
          <p>{screen.message}</p>
          <Attempt run={run} />
          <Rating rate={screen.rate} />
          {last && <><p>Предыдущая попытка</p><Attempt run={last} actions={actions} /></>}
        </Layout>
      );
    }
  }
}

export function Dialogs() {
  const { title, screen, actions } = dialogView.useSnapshot();
  return <dialog aria-labelledby="title" onCancel={e => { e.preventDefault(); actions?.dismiss(); }}>
    <div className="row">
      <h2 id="title">{title}</h2>
      <Button id="close" aria-label="Закрыть" onClick={actions?.dismiss}><ShiftIcon name="close" /></Button>
    </div>
    {screen && actions && <Content screen={screen} actions={actions} />}
  </dialog>;
}
