import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import React, { useLayoutEffect, useRef } from 'react';
import { createSnapshot } from '../../shared/lib/snapshot';
import { Button } from '../../shared/ui/Button';
import { QuietButton } from '../../features/shift-controls';
import { ShiftIcon } from '../../entities/shift';
import { Clock, clockView } from '../shift/ui/Clock';
import { MissionHeader, toolbar } from '../shift/ui/Toolbar';
import { Mission, summary, Toast, toast } from '../shift/ui/Mission';
import { fmt } from '../shift/api/history';

const areas = ['Сортировка','Хранилище №09'];
const titles = {map:'Карта помещений', history:'История попыток', help:'Как играть', restart:'Начать сначала?'};

function Plan({layout, pos, zone}) {
  const tiles = (rects,fill) => rects.map(([x,u,y,v],i) =>
    <rect key={i} x={x-.5} y={y-.5} width={u-x+1} height={v-y+1} fill={fill}/>);
  const [a,b] = layout.vent;
  return <svg className="plan" viewBox="-5 -10 16 20" aria-label="Сортировка и хранилище">
    {tiles(layout.bridge,'#467085')}
    {tiles(layout.room,zone ? '#213747' : '#1f5758')}
    {tiles(layout.store,zone ? '#1f5758' : '#213747')}
    <path d={`M${a}L${b}`} stroke="#b7c3d6" strokeWidth=".12" strokeDasharray=".28 .2"/>
    <text x="-1" y="-7.8">09 · Хранилище</text>
    <text x="3" y="3">01 · Сортировка</text>
    <text x="8" y="8.3">Лифт</text>
    <circle cx={pos[0]} cy={pos[1]} r=".36" fill="#79f1da" stroke="#04101b" strokeWidth=".1"/>
  </svg>;
}

function Overlay({screen, state, mission, layout, history, close}) {
  const ref = useRef(null);
  useLayoutEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={close}>
    <h2 id="dialog-title">{titles[screen]}</h2>
    <div id="body">
      {screen==='map' && <>
        <Plan layout={layout} pos={mission.snapshot().pos} zone={state.zone}/>
        <p>Бирюзовая точка — Рэн. Пунктиром отмечена вентиляция. Слева проход через перила, справа мост.</p>
        <b>{state.panel.code}</b><p>{state.panel.flow}</p>
      </>}
      {screen==='history' && <>
        <p>Завершённые попытки в этой вкладке</p>
        {!history.length && <p>Пока нет завершённых вылазок.</p>}
        {history.map((item,i) => <p key={i}><b>{item.time}</b> · {item.desc}</p>)}
      </>}
      {screen==='help' && <>
        <p><b>{state.panel.title}</b> · {state.panel.desc}</p>
        <p>Коснись пола, чтобы идти. Коснись идущего Рэна, чтобы остановить его. Коснись ещё раз, чтобы сменить позу, продолжить или отменить путь.</p>
        <p>Удерживай палец 250 мс и веди по полу. Пока выбираешь путь, время стоит. На ручной паузе можно добавить к маршруту ещё один участок.</p>
        <p>Свайп или правая кнопка мыши сдвигает камеру. Два пальца или колесо меняют масштаб. Кнопка кадра возвращает вид на текущую область.</p>
        <p>Кейс без накладной проверяет оператор. Его можно отвлечь шумом привода. Отклонённый кейс отправят в хранилище №09.</p>
        <p>«Тихо» позволяет присесть. Свет и щит управляются дистанционно. Тихие шаги не слышны. Знак вопроса означает проверку, восклицательный знак — погоню. Если скрыться, патруль проверит последнее место, где тебя видели.</p>
      </>}
      {screen==='restart' && <p>Текущий маршрут и состояние линии будут сброшены.</p>}
    </div>
    <div id="actions">
      <Button variant="primary" onClick={close}>Вернуться</Button>
      <Button id="reset" onClick={()=>{mission.reset(); close();}}>Начать сначала</Button>
    </div>
  </dialog>;
}

function Hud({store, mission, open, close, layout, history}) {
  const state = store.useSnapshot();
  const {panel, job, zone, visible, hidden, screen, paused, moving, dark, low, cartDisabled} = state;
  const done = state.finished;
  const status = state.selecting || (job==='caught' ? 'Задержан' : done ? 'Смена завершена' : paused ? 'Пауза' : hidden ? 'В укрытии' :
    state.threat || (moving ? 'В пути' : 'Вне обзора'));
  const [label,act] = panel.first ?? [];
  const [noiseLabel,noise] = panel.second ?? [];
  return <>
    <main>
      <MissionHeader area={zone ? '09' : '01'}/>
      <section className="mission"><Mission title="Без накладной"/><Clock/></section>
      <div id="stage"/>
      <footer>
        <div className="feedback">
          {noise && <Button id="alt" onClick={noise}>{noiseLabel}</Button>}
          <Toast/>
        </div>
        <div id="playing">
          <div id="context" className="row">
            <div>
              <b id="task">{panel.title}</b>
              <p><span id="zone">{areas[zone]}</span> · <span id="hit" className={visible ? 'danger':'status'}>{status}</span></p>
            </div>
            {moving && !done && <Button disabled={!state.canStop} onClick={mission.stop}>Стоп</Button>}
            {act && !moving && <Button variant="primary" id="action" onClick={act}>{label}</Button>}
            {!act && !moving && <Button onClick={()=>open('restart')}>Заново</Button>}
          </div>
          <div id="controls" className="slots" style={{visibility:done ? "hidden" : "visible"}}>
            <QuietButton quiet={low} onClick={mission.toggleLow}/>
            <Button id="lamp" pressed={dark} onClick={mission.light}><ShiftIcon name="optic"/>{dark?'Вкл. свет':'Выкл. свет'}</Button>
            <Button id="cart" disabled={cartDisabled} onClick={mission.shift}>
              <ShiftIcon name="armor"/>Щит
            </Button>
          </div>
        </div>
      </footer>
    </main>
    {screen && <Overlay {...{screen,state,mission,layout,history,close}}/>}
  </>;
}

export function mountHud(mission, layout) {
  const store = createSnapshot({});
  let screen, mode='full', finished=false;
  const history=[];
  function open(name) { mission.cancelInput(); screen=name; refresh(); }
  function close() { screen=undefined; refresh(); }
  const actions = {
    hints(value) { mode=value; refresh(); },
    zoom:mission.toggleZoom, pause:mission.toggleRun, sound:mission.toggleSound,
    history:()=>open('history'), map:()=>open('map'), help:()=>open('help'),
  };
  function refresh() {
    const state=mission.hud();
    const {panel,job,paused,manual,muted,message,time}=state;
    const done=state.finished;
    const timer=fmt(time);
    if(done && !finished) history.unshift({time:timer,desc:panel.desc});
    finished=done;
    store.publish({...state,screen});
    toolbar.publish({ready:true,playing:!done,enlarged:manual,zoomLabel:manual?'Вернуть кадр':'Приблизить область',sound:!muted,paused:paused&&!done,mode,actions});
    clockView.publish({...clockView.read(),timer});
    const goal=done ? panel.desc : job==='carry' ? 'Вернись с кейсом в лифт' : 'Забери кейс К-17 и вернись в лифт';
    summary.publish({full:goal,current:goal,intel:'',danger:false});
    const advice = {
      intro: panel.second ? 'К-17 придёт первым' : 'Оператор отошёл от стола',
      incoming: panel.second ? 'Сканер проверяет К-17' : 'Оператор у щита',
      hold: panel.second ? 'Оператор у сканера' : 'Кейс уйдёт на боковой лоток',
      transfer: panel.desc,
      bay: state.zone ? 'Вернись в сортировку' : 'Забери К-17 за сканером',
      vault: state.zone ? 'Коснись кейса на тумбе' : 'Найди вход в №09',
      carry: state.zone ? 'Вернись в сортировку' : 'Иди к жёлтым стрелкам у лифта',
    };
    const warning = !done && {
      'На виду':'Уйди из сектора', 'Погоня':'Скройся за укрытием', 'Захват':'Разорви контакт', 'Ищет Рэна':'Охрана потеряла след'
    }[state.threat];
    const text=warning || message || (mode==='full' ? advice[job] : '') || '';
    toast.publish({full:text,current:text,hidden:!text || mode==='off'});
  }
  refresh();
  const root=document.getElementById('root');
  root.removeAttribute('role');
  flushSync(()=>createRoot(root).render(<Hud {...{store,mission,open,close,layout,history}}/>));
  return {refresh, blocked:()=>!!screen};
}
