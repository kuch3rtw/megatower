import { createRenMenu } from '../../shared/ren/menu';
import { bindHoldCancel } from '../../shared/ren/walk-hold';
import { image } from '../shift/sorting/art';
import { loadDeck, loadScene } from './deck';
import '../shift/style.css';
import './scene.css';
import { mountHud } from './hud.jsx';
import { paintSkyline } from '../../shared/lib/skyline';
import { gridRoute, cellKey, walkStep, WalkMemory, walkPrefix, joinWalk } from '../../entities/shift';
import layout from './layout.json';
import { createRunner } from './runner';
import { createMission } from './mission.js';
const $ = (q) => document.querySelector(q);
async function start() {
  const scene = loadScene();
  const [runner, deck, gate, wing] = await Promise.all([
    scene.then(createRunner), loadDeck(scene), image('gate.webp'), image('wing.webp')
  ]);
  const lifetime = new AbortController();
  const menu = createRenMenu(lifetime.signal);
  const mission = createMission(document, layout, { gridRoute, cellKey, walkStep, WalkMemory, walkPrefix, joinWalk }, {gate, wing}, runner, deck, menu);
  const c = $('canvas');
  bindHoldCancel(c,mission.cancelInput,lifetime.signal);
  window.addEventListener('pagehide', mission.cancelInput);
  const hud = mountHud(mission, layout);
  const city = document.createElement('canvas');
  city.setAttribute('aria-hidden','true');
  city.className = 'city';
  c.after(city);
  const stage = $('#stage');
  let painted = false;
  function size() {
    const w = c.clientWidth, h = c.clientHeight;
    if (c.width !== w*2 || c.height !== h*2 || !painted) {
      c.width = w*2;
      c.height = h*2;
      paintSkyline(city,w,h,Math.min(devicePixelRatio,2));
      painted = true;
    }
    const r = stage.getBoundingClientRect();
    mission.setViewport({left:r.left*2,top:r.top*2,width:r.width*2,height:r.height*2});
  }
  size();
  const observer = new ResizeObserver(size);
  observer.observe(c);
  observer.observe(stage);
  let prev = performance.now();
  function tick(t) {
    if (!hud.blocked()) mission.update(Math.min(0.12, (t - prev) / 1000));
    prev = t;
    mission.render();
    hud.refresh();
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
start().catch((error) => {
  console.error(error);
  $('#root').textContent = 'Не удалось загрузить сортировку. Обнови страницу.';
});
