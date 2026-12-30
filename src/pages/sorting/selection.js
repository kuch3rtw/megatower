import { iconPath } from '../../entities/shift';
import { interactionRing, walkColor } from '../../shared/ren/walk';
import { edgePhase } from '../../shared/ui/neon';

// Share the tap anchors and their projected heights with both kinds of marks.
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

// Emitter endpoints in the local coordinates of the Blender parts in sorting_kit.py and sorting_scene.py.
// Short strips light the hardware itself, with a warmer pool on the objective.
const lamps = {
  cut:     [[-.34,.229,1.705, .34,.229,1.705],[-.21,.399,1.314, .21,.399,1.314]],
  scan:    [[-.12,0,1.25, .12,0,1.25],[0,.2,1.05, 0,.2,1.05]],
  request: [[-.45,-.26,2.55, .45,-.26,2.55],[.07,.31,2.11, .38,.31,2.11]],
  rail:    [[0,-.42,.99, 0,.42,.99]],
  hole:    [[-.455,.479,.16, -.455,.479,.65],[.455,.479,.16, .455,.479,.94]],
  bridge:  [[-.43,-.38,.05, -.43,.38,.05],[.43,-.38,.05, .43,.38,.05]],
  vent:    [[-.22,-.418,.122, .22,-.418,.122],[-.22,.418,.122, .22,.418,.122]],
  exit:    [[-.32,.1,.06, 0,-.1,.06],[0,-.1,.06, .32,.1,.06]],
};

export function paintAvailable(g, key, target, loc, time, freight, phase) {
  const [x,y] = loc.project(target.cell);
  const passage = ['rail','hole','bridge','vent'].includes(key);
  const tint = passage ? '#46c7ca' : key==='scan' || key==='request' ? walkColor : '#ffa247';
  const focused = phase!==undefined;
  const power = focused ? .82 : (passage ? .31 : .46) + .12*edgePhase(time+x+3.75);
  const sweep = focused && phase<1 ? .5-.5*Math.cos(Math.PI*phase) : undefined;
  // When the clamp drops below the grating only light spilling onto the rim is visible.
  const strips = key==='take' ? [freight.farJaw,freight.nearJaw].map(([,v,z])=>{
    const dy = v-target.cell[1], height = Math.max(.05,z+.339);
    return [-.11,dy,height, .11,dy,height];
  }) : lamps[key];
  g.save();
  g.translate(x,y);
  g.globalCompositeOperation = 'lighter';
  for (const [a,b,h,c,d,k] of strips) {
    const [u,v] = loc.project([a,b]);
    const [r,s] = loc.project([c,d]);
    const top = v-h*Math.sqrt(.75), end = s-k*Math.sqrt(.75);
    const cx=(u+r)/2, cy=(top+end)/2, radius=focused ? .85 : passage ? .45 : .65;
    const glow=g.createRadialGradient(cx,cy,0,cx,cy,radius);
    glow.addColorStop(0,tint+'82');
    glow.addColorStop(.42,tint+'2e');
    glow.addColorStop(1,tint+'00');
    g.globalAlpha=power;
    g.fillStyle=glow;
    g.fillRect(cx-radius,cy-radius,2*radius,2*radius);
    g.beginPath();
    g.moveTo(u,top);
    g.lineTo(r,end);
    g.strokeStyle=tint;
    g.lineWidth=Math.max(.055,2.7/loc.s);
    g.stroke();
    if (sweep!==undefined) {
      // One reflection travels along the emitter, then settles to a steady light.
      const px=u+(r-u)*sweep, py=top+(end-top)*sweep;
      const size=Math.max(.3,16/loc.s);
      const shine=g.createRadialGradient(px,py,0,px,py,size);
      shine.addColorStop(0,'#ffffff');
      shine.addColorStop(.28,tint+'ac');
      shine.addColorStop(1,tint+'00');
      g.globalAlpha=.72*Math.sin(Math.PI*phase);
      g.fillStyle=shine;
      g.fillRect(px-size,py-size,2*size,2*size);
    }
  }
  g.restore();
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
