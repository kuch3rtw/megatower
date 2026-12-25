import { ActionArc } from '../../shared/ui/ActionArc';
import { Mission, Toast } from './ui/Mission';
import { FrameStats } from './ui/FrameStats';
import { Toolbar } from './ui/Toolbar';
import { ShiftIcon } from '../../entities/shift';
import { Dialogs } from './ui/Dialogs';
import { useLayoutEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Controls } from '../../features/shift-controls';
import { Button } from '../../shared/ui/Button';
import { Context } from './ui/Context';
import { Clock } from './ui/Clock';
import { mountShift, type Arrival } from './runtime';

function useShiftSession(arrival?:Arrival) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => mountShift(canvas.current!,arrival), [arrival]);
  return canvas;
}

function ShiftPage({arrival}:{arrival?:Arrival}) {
  const canvas = useShiftSession(arrival);
  return <>
    <canvas ref={canvas}
      aria-label="Склад. Коснись пола, чтобы идти. Коснись предмета и выбери, подойти или воспользоваться им."
    />
    <main>
      <header>
        <a className="brand" href="./" aria-label="Вернуться в меню">
          <svg viewBox="0 0 32 32">
            <path fill="currentColor" d="M2 25V9l6-3v16zm10 3V5l6-3v23zm10-5V10l6 3v13z" />
          </svg>
          ← Меню <span>/ 09</span>
        </a>
        <Toolbar />
      </header>
      <section className="mission">
        <Mission />
        <Clock />
      </section>
      <div id="stage" />
      <ActionArc />
      <Button id="steal" aria-label="Украсть карту" hidden>
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <g className="hand" transform="rotate(28 16 16)" fill="currentColor">
            <path d="M10 26v-2l-6-8a2 2 0 0 1 3-2.5L10 17V6a1.65 1.65 0 0 1 3.3 0v8h1.3V3.8a1.7 1.7 0 0 1 3.4 0V14h1.3V5a1.65 1.65 0 0 1 3.3 0v10H24V9a1.55 1.55 0 0 1 3.1 0v9q0 3-4 7v1Z"/>
            <path d="M10 27.5h13V30H10z"/>
          </g>
          <path className="cross" d="M9 9l14 14m0-14L9 23" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
        </svg>
      </Button>
      <footer>
        <div className="feedback">
          <Button id="return-deck" hidden>↓ На техэтаж</Button>
          <Button id="drop" hidden>Положить</Button>
          <Toast />
        </div>
        <div id="setup">
          <p id="detail"></p>
          <div className="launch">
            <a href="./workshop.html">Мастерская ↗</a>
            <Button variant="primary" id="start" disabled>Начать вылазку <ShiftIcon name="arrow" /></Button>
          </div>
        </div>
        <div hidden id="playing">
          <Context />
          <Controls />
        </div>
      </footer>
    </main>
    <Dialogs />
    {import.meta.env.DEV && <FrameStats />}
  </>;
}

export function startMission(host:HTMLElement,arrival?:Arrival) {
  const root=createRoot(host);
  root.render(<ShiftPage arrival={arrival} />);
  return ()=>root.unmount();
}
