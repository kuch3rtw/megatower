import { approachWalk, walkHoldLabel } from '../../shared/ren/walk-hold';
import { labelWidth, paintLabel } from '../../shared/ren/label';
import { deckSigns, paintSign, positionSign } from './exit-controls';
import { project } from '../lab/camera';
import type { ReturnTrip } from '../shift/runtime';
import { returnCell, landing, platform, rideSeconds, routeTo, boardPoint } from './transfer';
import { drawTravel, rideSky, loadLanding, releaseLanding, type TravelView } from './lift-view';
import { ease } from './transit';
import type { Cell } from '../lab/path';

type Mode='enter'|'select'|'ride'|'exit'|'floor'|'walk'|'dock'|'loading'|'unload';
type Hooks={
  resume():Promise<void>;
  suspend():void;
  home():void;
  begin():Promise<void>;
  runner(p:Cell,heading:number,moving:boolean):CanvasImageSource;
  lobby():void;
};

export function journey(canvas:HTMLCanvasElement,nav:HTMLElement,status:HTMLElement,hooks:Hooks) {
  const view:TravelView={technical:false,boarding:0,ride:0,docking:0,pos:landing.lift,path:[]};
  const title=document.querySelector('h1')!, label=document.querySelector('small')!;
  const c=canvas.getContext('2d')!;
  let mode:Mode='enter', heading=Math.PI, intent:'lift'|'platform'|undefined;
  let camera={x:0,y:0,scale:1};
  let ready=false, carrying=false, selecting=false;
  function controls(text:string,buttons:[string,()=>void][]=[]){
    nav.classList.toggle('lift-controls',mode==='select');
    status.textContent=text;
    nav.hidden=!buttons.length;
    nav.replaceChildren();
    for(const [caption,fn] of buttons) {
      const button=document.createElement('button');
      if (mode==='floor') button.setAttribute('aria-label',caption);
      else button.textContent=caption;
      button.onclick=fn;
      nav.append(button);
    }
  }
  function select(){
    mode='select';
    heading=0;
    title.textContent='Лифт A';
    label.textContent=view.technical ? 'Т · ТЕХНИЧЕСКИЙ' : 'KOMACHI';
    controls('Выбери этаж',[
      ['Выйти',exit],
      [view.technical ? '↑ Komachi' : '↓ Технический',depart],
    ]);
  }
  function depart(){
    mode='ride';
    ready=false;
    controls(view.technical ? 'Поднимаемся в Komachi' : 'Спускаемся на технический этаж');
    const load=view.technical ? hooks.resume() : loadLanding();
    load.then(()=>{ready=true;}).catch(()=>{
      view.ride=0;
      select();
      status.textContent='Этаж недоступен. Попробуй ещё раз.';
    });
  }
  function exit(){
    mode='exit';
    heading=0;
    controls('Выходим из лифта');
    label.textContent=view.technical ? 'СЛУЖЕБНЫЙ УРОВЕНЬ' : 'KOMACHI';
    title.textContent=view.technical ? 'Технический этаж' : 'Холл';
  }
  function floor(){
    mode='floor';
    intent=undefined;
    controls('Коснись пола, чтобы идти',[
      ['Лифт A',()=>walk(landing.lift,'lift')],
      ['На склад',()=>walk(platform.stop,'platform')],
    ]);
  }
  function plan(target: Cell, avoid?: Cell) {
    const start=view.path[0]??view.pos;
    const steps=routeTo(start,target,avoid);
    return steps && (start===view.pos ? steps : [start,...steps]);
  }
  function walk(target:Cell,action?:typeof intent,steps=plan(target)) {
    if (!steps) return;
    view.path=steps;
    intent=action;
    mode='walk';
  }
  function projectPoint(point: Cell) {
    const u=(point.x-canvas.clientWidth/2)/camera.scale+camera.x;
    const v=(point.y-(canvas.clientHeight-42)/2)/camera.scale+camera.y;
    const [ox,oy]=project(landing,0,0);
    const x=Math.floor((u-ox)/256+(v-oy)/128),y=Math.floor((v-oy)/128-(u-ox)/256);
    return {u,v,x,y};
  }
  let trail: Cell[] | undefined;
  function selectFloor(point: Cell) {
    if(mode!=='floor' && mode!=='walk') return;
    const {x,y}=projectPoint(point);
    selecting=true;
    const direct=plan({x,y});
    const steps=direct && approachWalk(trail,{x,y},direct,plan,
      (a,b) => routeTo(a,b)?.length === 1,view.path.length ? 1 : 0);
    view.preview=steps;
    if (!steps) return;
    trail=steps;
    return () => walk({x,y},undefined,steps);
  }
  function pick(point:Cell,commit=false) {
    if(mode!=='floor' && mode!=='walk') return;
    const {u,v,x,y}=projectPoint(point);
    const [a,b]=project(landing,landing.lift.x,0);
    const lift=u>=a-36 && u<a+256 && v<=b+(u-a)/2+36 && v>=b+(u-a)/2-442;
    const freight=x>=platform.x && x<platform.x+platform.span && y>=platform.y && y<platform.y+platform.span;
    const target=lift ? landing.lift : freight ? platform.stop : {x,y};
    if (commit) walk(target,lift ? 'lift' : freight ? 'platform' : undefined);
    else view.preview=lift || freight ? undefined : plan(target);
    return !lift && !freight;
  }
  function update(dt:number) {
    if(mode==='enter'){
      view.boarding=Math.min(1,view.boarding+dt/1.76);
      if(view.boarding===1) select();
    } else if(mode==='ride'){
      view.ride=Math.min(1,view.ride+dt/rideSeconds);
      if(view.ride===1 && ready) {
        view.ride=0;
        view.technical=!view.technical;
        if(view.technical) hooks.suspend();
        else releaseLanding();
        exit();
      }
    } else if(mode==='exit'){
      view.boarding=Math.max(0,view.boarding-dt/1.76);
      if(!view.boarding) {
        if(!view.technical) {hooks.home();return false;}
        view.pos=landing.lift;
        floor();
      }
    } else if(mode==='walk') {
      const next=view.path[0];
      if(next) {
        const dx=next.x-view.pos.x,dy=next.y-view.pos.y;
        const t=Math.min(1,dt*2.7/Math.hypot(dx,dy));
        heading=Math.atan2(dx,dy);
        if(t===1) view.pos=view.path.shift()!;
        else view.pos={x:view.pos.x+dx*t,y:view.pos.y+dy*t};
      }
      if(!view.path.length) {
        if(intent==='lift') {mode='enter';heading=Math.PI;controls('Входим в лифт');}
        else if(intent==='platform') {
          mode='dock';
          heading=Math.PI;
          controls('Подъём на склад · 00');
        } else floor();
      }
    } else if(mode==='unload'){
      view.docking=Math.max(0,view.docking-dt/1.15);
      if(!view.docking) {
        floor();
        status.textContent=carrying ? 'Кейс К-17 у Рэна' : 'Можно вернуться в Komachi или снова подняться';
      }
    } else if(mode==='dock'){
      view.docking=Math.min(1,view.docking+dt/1.15);
      if(view.docking===1) {
        mode='loading';
        hooks.begin().catch(()=>{
          view.docking=0;
          floor();
          status.textContent='Не удалось запустить подъём. Попробуй ещё раз.';
        });
      }
    }
    return true;
  }
  let time=0;
  controls('Входим в лифт');
  return {
    pick, selectFloor,
    get selecting() { return selecting; },
    fromWarehouse(trip:ReturnTrip) {
      mode='loading';
      carrying=trip.carrying;
      heading=trip.facing;
      view.technical=true;
      view.docking=1;
      view.pos=returnCell(trip.offset);
      view.path=[];
      view.preview=undefined;
      intent=undefined;
      title.textContent='Технический этаж';
      label.textContent='СЛУЖЕБНЫЙ УРОВЕНЬ';
      controls(carrying ? 'Возвращение с К-17' : 'Возвращение со склада');
    },
    undock(){mode='unload';},
    suspend:hooks.suspend,
    cancel(){trail=undefined; view.preview=undefined; selecting=false;},
    frame(dt:number) {
      if(!selecting && !update(dt)) return;
      c.resetTransform();
      c.clearRect(0,0,canvas.width,canvas.height);
      c.scale(canvas.width/canvas.clientWidth,canvas.height/canvas.clientHeight);
      rideSky(c,view.ride,view.technical);
      const p=view.boarding ? boardPoint(view.technical,view.boarding) : view.pos;
      const moving=(view.boarding>.24 && view.boarding<.98) || mode==='walk';
      const runner=hooks.runner(p,heading,moving);
      camera=drawTravel(c,{...view,transition:!!intent && !selecting,docking:ease(view.docking)},hooks.lobby,runner);
      if (selecting) {
        const text=walkHoldLabel(!!view.preview);
        c.save();
        paintLabel(c,canvas.clientWidth/2,20,labelWidth(c,text),text,view.preview ? '#7ff5dc' : '#ffca76');
        c.restore();
      } else time+=dt;
      if(mode==='floor' || mode==='walk') {
        const {x,y,scale}=camera;
        const left=canvas.clientWidth/2-x*scale, top=(canvas.clientHeight-42)/2-y*scale;
        c.save();
        c.translate(left,top);
        c.scale(scale,scale);
        deckSigns(scale).forEach((sign,i)=>{
          paintSign(c,sign,time);
          positionSign(nav.children[i] as HTMLElement,sign,{left,top,scale});
        });
        c.restore();
      }
    }
  };
}
