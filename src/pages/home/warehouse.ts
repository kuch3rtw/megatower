import { startMission } from '../shift/page';
import css from '../shift/style.css?inline';

const style=document.createElement('style');
style.textContent=css;
document.head.append(style);
const root=document.getElementById('root')!;
const stop=startMission(root,{
  async leave(trip) {
    // A standalone warehouse tab has no suspended hub to resume.
    const [{reverse},{default:html}]=await Promise.all([import('./arrival'),import('../../../index.html?raw')]);
    const warehouse=root.querySelector('canvas')!;
    const parsed=new DOMParser().parseFromString(html,'text/html');
    parsed.querySelectorAll('script, #title-screen').forEach(node=>node.remove());
    stop();
    style.remove();
    document.title=parsed.title;
    document.body.dataset.start='technical';
    warehouse.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:40;background:#081421';
    document.body.replaceChildren(...Array.from(parsed.body.childNodes),warehouse);
    history.replaceState(null,'','./');
    try {
      const hub=await import('./main');
      await hub.hubReady;
      const resume=hub.restoreReturn(trip);
      await reverse(warehouse,trip.pivot);
      resume();
    } catch (error) {
      console.error(error);
      warehouse.remove();
      document.body.inert=false;
      document.querySelector('output')!.textContent='Не удалось загрузить технический этаж. Обнови страницу.';
    }
  },
});
