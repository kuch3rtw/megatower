import { iconPath } from '../../entities/shift';
import { interactionRing, walkColor } from '../../shared/ren/walk';

// Only the active command is marked. Anchors use the same positions and projected
// heights as the corresponding taps, not the adjacent approach cell.
export function selectionTargets(layout, controls, vault, hole, rail) {
  return {
    cut: {radius:.46, label:'К электрощиту', icon:'power', cell:controls.disconnect, height:1.08},
    scan: {radius:.48, label:'К сканеру', icon:'terminal', cell:controls.panel, height:.92},
    request: {radius:.67, label:'К пульту', icon:'terminal', cell:vault.terminal.panel, height:2.24},
    take: {radius:.75, label:'За кейсом', icon:'parcel', cell:layout.key, height:.87},
    exit: {radius:.67, label:'К лифту', icon:'lift', cell:layout.lift, height:.05},
    hole: {radius:.66, label:'К лазу', icon:'arrow', cell:hole, height:.38},
    rail: {label:'К перилам', icon:'climb', ...rail},
    vent: {radius:.65, label:'К вентиляции', icon:'vent', cell:layout.vent[0], height:.1},
    bridge: {radius:.65, label:'К мосту', icon:'arrow', cell:[1,-1.5], height:.5,
      reverse:{cell:[1,-4],height:.08,radius:.64}},
  };
}

const glyphs = new Map();
export function paintSelection(g, target, loc, viewport) {
  const [u,v] = loc.project(target.cell);
  const x = loc.x+u*loc.s, y = loc.y+(v-target.height)*loc.s;
  const {left,top,width,height} = viewport;
  if (x<left || x>left+width || y<top || y>top+height) return;
  const radius = Math.max(11,Math.min(24,loc.s*.21));
  const size = Math.max(12,Math.min(16,loc.s*.18));
  const offset = radius+size+5;
  const dy = y-top < (offset+size+2)*2 ? offset : -offset;
  const dx = (Math.max(left+size*2+4,Math.min(left+width-size*2-4,x))-x)/2;
  g.save();
  // Work in CSS pixels after world projection so the symbol stays legible at minimum zoom.
  g.setTransform(2,0,0,2,x,y);
  interactionRing(g,{x:0,y:0},walkColor,radius);
  g.translate(dx,dy);
  g.beginPath();
  g.arc(0,0,size,0,Math.PI*2);
  g.fillStyle='#061521';
  g.fill();
  g.strokeStyle=walkColor;
  g.lineWidth=1.8;
  g.stroke();
  g.scale(size/16,size/16);
  g.translate(-12,-12);
  if (!glyphs.has(target.icon)) glyphs.set(target.icon,new Path2D(iconPath(target.icon)));
  g.lineWidth=2.3;
  g.stroke(glyphs.get(target.icon));
  g.restore();
  return {x:x+2*dx,y:y+2*dy,radius:2*size};
}

// Descriptions apply only while choosing. Once confirmed, the route owns its
// shorter status label and glyph.
export const arcText = {
  cut: ['Электрощит','Отключить','Разовое отключение света'],
  scan: ['Сканер','Перехватить','Снять К‑17 с линии'],
  request: ['Пульт выдачи','Запросить','Подать К‑17 на приёмник'],
  take: ['Кейс К‑17','Забрать','Забрать кейс с приёмника'],
  exit: ['Лифт','Уехать','Вернуться с кейсом'],
  hole: ['Лаз','Укрыться','Спрятаться под конвейером'],
  rail: ['Перила','Перелезть','Пройти по служебному мостику'],
  vent: ['Решётка вентиляции','Пролезть','Пройти по воздуховоду'],
  bridge: ['Переход','Перейти','Пройти по мосту'],
};
