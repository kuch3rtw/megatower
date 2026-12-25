import { paintSkyline } from '../../shared/lib/skyline';
import mealUrl from '../../../art/home/renMeal.webp';

async function boot() {
  const title=document.getElementById('title-screen')!;
  const sky=document.querySelector<HTMLCanvasElement>('#sky')!;
  const button=title.querySelector<HTMLButtonElement>('#begin')!;
  const label=button.querySelector('span')!;
  const help=title.querySelector<HTMLDialogElement>('#title-help')!;
  title.querySelector<HTMLButtonElement>('#instructions')!.onclick=()=>help.showModal();
  const resize=()=>paintSkyline(sky,innerWidth,innerHeight,Math.min(devicePixelRatio,2));
  resize();
  window.addEventListener('resize',resize);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const loop=new Image();
    loop.className='meal';
    loop.fetchPriority='low';
    loop.onload=()=>title.querySelector('.meal')?.replaceWith(loop);
    loop.src=mealUrl;
  }
  try {
    const hub=await (await import('./main')).hubReady;
    if (!hub) throw new Error('Missing start screen');
    button.onclick=()=>{
      button.disabled=true;
      window.removeEventListener('resize',resize);
      delete document.body.dataset.start;
      title.remove();
      hub.start();
    };
    label.textContent='Начать игру';
  } catch (error) {
    console.error(error);
    label.textContent='Повторить загрузку';
    button.onclick=()=>location.reload();
  }
  button.disabled=false;
}

void boot();
