import type { ReturnTrip } from '../shift/runtime';
import { ease, mix } from './transit';
import { dockCamera } from './transfer';

const missionUrl = './shift.html?from=komachi';

function importMission() {
  return Promise.all([import('../shift/page'), import('../shift/style.css?inline')]);
}

export async function loadMission(load = importMission) {
  // A tab without a controlling worker can outlive its hashed chunks.
  // Recover before detaching the hub, never after the simulation has started.
  try {
    return await load();
  } catch (error) {
    if (!navigator.onLine || !(error instanceof TypeError)) throw error;
    console.warn('Mission module unavailable, opening the standalone mission', error);
    location.replace(missionUrl);
  }
}

// Keep the live deck in front until the warehouse can render its own platform
// at the same pivot and scale. The simulation clock starts only after docking.
export async function arrive(canvas:HTMLCanvasElement,prepare:()=>Promise<void>,restore:(trip:ReturnTrip)=>()=>void) {
  const before=location.href, title=document.title;
  const modules = await loadMission();
  if (!modules) return;
  const [{startMission},{default:css}] = modules;
  const sky=document.querySelector<HTMLCanvasElement>('#sky')!;
  const rect=canvas.getBoundingClientRect();
  const {x,y,scale}=dockCamera(rect.width,rect.height);
  const origin={x:rect.x+x,y:rect.y+y};
  const previous=Array.from(document.body.childNodes);
  const parent=canvas.parentElement!;
  const overlay=document.createElement('div');
  overlay.style.cssText='position:fixed;inset:0;z-index:20;overflow:hidden;background:#081421';
  const style=document.createElement('style');
  style.textContent=css;
  const homeStyle=document.querySelector<HTMLStyleElement>('#hub-style')!;
  const root=document.createElement('div');
  root.id='root';
  root.inert=true;
  root.style.opacity='0';
  canvas.style.cssText='position:absolute;inset:auto;left:'+rect.x+'px;top:'+rect.y+'px;width:'+rect.width+'px;height:'+rect.height+'px';
  sky.style.cssText='position:absolute;inset:0;width:100%;height:100%;opacity:.55';
  overlay.append(sky,canvas);
  document.body.replaceChildren(root,overlay);
  homeStyle.remove();
  document.head.append(style);
  let stop:(()=>void)|undefined;
  function restoreHub() {
    stop?.();
    style.remove();
    document.head.append(homeStyle);
    canvas.style.cssText=sky.style.cssText='';
    parent.prepend(canvas);
    document.body.replaceChildren(...previous);
  }
  try {
    await new Promise<void>((complete,fail)=>{
      stop=startMission(root,{
        fail,
        async leave(trip) {
          await prepare();
          const warehouse=root.querySelector('canvas')!;
          restoreHub();
          document.title=title;
          history.replaceState(null,'',before);
          const resume=restore(trip);
          await reverse(warehouse,trip.pivot);
          resume();
        },
        dock:frame=>new Promise<void>((finish,reject)=>{
          let progress=0,last=0;
          const warehouse=root.querySelector('canvas')!;
          const hud=root.querySelector('main')!;
          function align(now:number) {
            try {

              const target=frame();
              if(last && !document.hidden) progress=Math.min(1,progress+Math.min(80,now-last)/1250);
              last=now;
              const t=ease(progress);
              const x=mix(origin.x,target.x,t),y=mix(origin.y,target.y,t);
              const ratio=mix(1,target.scale/(scale*4/3),t);
              overlay.style.transformOrigin=origin.x+'px '+origin.y+'px';
              overlay.style.transform='translate('+(x-origin.x)+'px,'+(y-origin.y)+'px) scale('+ratio+')';
              root.style.opacity='1';
              // The warehouse moves out from the shaft; both copies of the
              // moving platform coincide during the short overlap.
              warehouse.style.transformOrigin=target.x+'px '+target.y+'px';
              warehouse.style.transform='translate('+(x-target.x)+'px,'+(y-target.y)+'px) scale('+(ratio*scale*4/3/target.scale)+')';
              overlay.style.opacity=String(1-ease(Math.min(1,progress*2.7)));
              hud.style.opacity=String(ease(Math.max(0,(progress-.65)/.35)));
              if(progress<1) requestAnimationFrame(align);
              else {
                warehouse.style.transform=warehouse.style.transformOrigin=hud.style.opacity='';
                finish();
                complete();
              }
            } catch(err) {reject(err);}
          }
          requestAnimationFrame(align);
        }),
      });
    });
    root.style.cssText='';
    root.inert=false;
    overlay.remove();
    sky.width=0;
    document.title='Тихий груз · MEGATOWER';
    history.replaceState(null,'',missionUrl);
  } catch(err) {
    restoreHub();
    throw err;
  }
}

// Match the two deck pivots in viewport coordinates before lowering the camera.
export async function reverse(warehouse:HTMLCanvasElement,source:ReturnTrip['pivot']) {
  const canvas=document.querySelector<HTMLCanvasElement>('#scene')!;
  const rect=canvas.getBoundingClientRect();
  const local=dockCamera(rect.width,rect.height);
  const target={x:rect.x+local.x,y:rect.y+local.y,scale:local.scale*4/3};
  const panels=document.querySelectorAll<HTMLElement>('body > header, body > section, body > footer');
  panels.forEach(panel=>panel.style.opacity='0');
  document.body.inert=true;
  warehouse.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:40';
  document.body.append(warehouse);
  warehouse.style.transformOrigin=source.x+'px '+source.y+'px';
  canvas.style.transformOrigin=local.x+'px '+local.y+'px';
  await new Promise<void>(resolve=>{
    let last=0,progress=0;
    function align(now:number) {
      if(last && !document.hidden) progress=Math.min(1,progress+Math.min(80,now-last)/1150);
      last=now;
      const t=ease(progress);
      const x=mix(source.x,target.x,t),y=mix(source.y,target.y,t);
      const scale=mix(source.scale,target.scale,t);
      for(const [layer,p] of [[warehouse,source],[canvas,target]] as const) {
        layer.style.transform='translate('+(x-p.x)+'px,'+(y-p.y)+'px) scale('+scale/p.scale+')';
      }
      const reveal=ease(Math.max(0,(progress-.65)/.35));
      warehouse.style.opacity=String(1-reveal);
      panels.forEach(panel=>panel.style.opacity=String(reveal));
      if(progress<1) requestAnimationFrame(align);
      else resolve();
    }
    requestAnimationFrame(align);
  });
  canvas.style.transform=canvas.style.transformOrigin='';
  warehouse.remove();
  warehouse.width=0;
  panels.forEach(panel=>panel.style.opacity='');
  document.body.inert=false;
}
