import {
  dist, pt, seconds, relay, relayDepth, ductPosition, ventilation, type Game, type Point,
  type RelayAction, architecture,
} from '../../entities/shift';
import type { RoomCamera } from './camera';
import { centerU, project } from './projection';
import { drawExtractor, edgePulse } from './workshop';
const { duct } = architecture;
import bounds from '../../../art/shift/ventilation.bounds.json';

// Blade hubs, working parts, touch targets and floor share the Blender camera.
const origin = project({ ...relay.exit, z: -relayDepth });
const pivot = project({ ...duct.pivot, z: duct.pivot.z - relayDepth });
function at(p: Point, z = 0) {
  const { u, v } = project({ ...p, z: z - relayDepth });
  return pt(u-origin.u, v-origin.v);
}
const fans = duct.fans.map(p => at(pt(p.x-.832,p.y),.993));
const mounts = {
  exit: [-.64,1.9], duct: [-.64,1.9], tools: [-.66,.71],
  monitor: [-.639,.98], valve: [-.545,.48],
};
const fixtures = (Object.keys(mounts) as (keyof typeof mounts)[]).map(id => {
  const p = relay[id], [x,z] = mounts[id];
  return { id, p, face: at(pt(p.x+x,p.y),z) };
});
export const ventBounds = {
  left: pivot.u + bounds.left, top: pivot.v + bounds.top,
  right: pivot.u + bounds.right, bottom: pivot.v + bounds.bottom,
};
export function ventFrame(camera: RoomCamera) {
  const { w, h, x, y, s, pivotV } = camera;
  return { s, x: w/2+x+(origin.u-centerU)*s, y: h/2+y+(origin.v-pivotV)*s };
}
export function ventScreen(screen: (p: Point, z?: number) => Point, cell: Point) {
  return screen(ductPosition(cell), -relayDepth);
}

export function ventPin(camera: RoomCamera, id: RelayAction) {
  const f = ventFrame(camera);
  const face = id === 'wires' ? terminals : fixtures.find(item => item.id === id)!.face;
  return pt(f.x + face.x * f.s, f.y + face.y * f.s);
}

export function ventHit(camera: RoomCamera, g: Game, p: Point): Point | RelayAction | undefined {
  const f = ventFrame(camera);
  const local = pt((p.x-f.x)/f.s, (p.y-f.y)/f.s);
  const nearest = ventilation.tiles.map(p => {
    const q = at(ductPosition(p));
    return { p, d: Math.hypot(local.x-q.x, 2*(local.y-q.y)) };
  }).sort((a,b) => a.d-b.d)[0];
  if (nearest.d < 46) return nearest.p;
  // Cabinet and ladder faces are on different axes. Undo the wall
  // slope before checking their hit areas, including the upper rungs.
  const u = local.x - terminals.x;
  const v = local.y - terminals.y - u * .5;
  if (Math.abs(u) < 70 && v >= -95 && v <= 65) return 'wires';
  for (const {id, p: stop, face} of fixtures) {
    if (id === 'duct' && !g.ventilation.ductEnabled) continue;
    if (id === 'exit' || id === 'duct') {
      const foot = at(stop), dx = local.x-foot.x, dy = local.y-foot.y + dx*.5;
      if (dx >= -112 && dx <= 14 && dy >= -397 && dy <= -42) return id;
    } else {
      const x = local.x-face.x, y = local.y-face.y+x*.5;
      if (Math.abs(x)<60 && Math.abs(y)<67) return id;
    }
  }
  return nearest.d < 143 ? nearest.p : undefined;
}

type Context = CanvasRenderingContext2D;
function rect(c: Context, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function metal(c: Context, x: number, y: number, w: number, h: number, colors: string[], vertical = false) {
  const grad = c.createLinearGradient(x, y, x + (vertical ? w : 0), y + (vertical ? 0 : h));
  colors.forEach((v, i) => grad.addColorStop(i / (colors.length - 1), v));
  c.fillStyle = grad;
  c.fillRect(x, y, w, h);
}
function pool(c: Context, x: number, y: number, r: number, color: string) {
  const glow = c.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, color);
  glow.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = glow;
  c.fillRect(x - r, y - r, r*2, r*2);
}
function label(c: Context, text: string, x: number, y: number, size: number, color: string) {
  c.font = 'bold ' + size + 'px monospace';
  c.fillStyle = color;
  c.textAlign = 'center';
  c.fillText(text, x, y);
}
const steel = ['#233748', '#91b5c3', '#557286', '#102136'];
function floor(c: Context, a: Point) {
  c.transform(1,-.5,1,.5,a.x,a.y);
}

const panel = pt(duct.panel.x, duct.panel.y + .158);
const terminals = at(panel, duct.panel.z - .062);
export function terminalScreen(screen: (p: Point, z: number) => Point) {
  return screen(panel, duct.panel.z - .062 - relayDepth);
}
function junction(c: Context, g: Game) {
  c.save();
  c.transform(.9,.45,0,.93,terminals.x,terminals.y);
  const cut = g.security.circuit === 'off';
  const t = cut ? Math.min(1, Math.max(0, (g.time - g.devices.wireCutAt) / .32)) : 0;
  const pulse = .68 + .28 * Math.sin(g.time * 4);
  for(const [i,color] of ['#ff4a26','#ffc450','#56dacf'].entries()) {
    const x = (i-1)*28;
    for(const dir of [-1,1]) {
      const end = x + dir * (13 + i * 2) * t;
      for(const size of [10,6,2]) {
        c.beginPath();
        c.moveTo(x,dir*43);
        c.quadraticCurveTo(x+(i-1)*9,dir*20,end,dir*12*t);
        c.strokeStyle = size===10 ? '#020914' : size===6 ? color : '#ffffff73';
        c.lineWidth = size;
        c.stroke();
      }
      metal(c,x-8,dir*40-6,16,12,steel);
      if (cut) rect(c,end-2,dir*12*t-3,4,6,'#edbe78');
    }
  }
  if (g.security.circuit === 'armed' && !g.devices.cutting && !g.ventilation.changingFloor)
    edgePulse(c, seconds(g.time), 48, 34, '#7ff5dc', Number(g.ventilation.order === 'wires'));
  const lamp = cut ? '#314254' : '#ff5939';
  const indicatorY = -72;
  rect(c,41,indicatorY,12,7,lamp);
  if (!cut) {
    c.globalAlpha *= pulse;
    pool(c,47,indicatorY+4,42,'#ff5325bc');
    if(dist(g.player.pos,relay.wires)<=2 || g.ventilation.order==='wires') {
      pool(c,0,0,86,'#72ffed39');
    }
  } else if (t<1) {
    pool(c,0,0,92*(1-t),'#ffdf95ee');
    for (let i=0;i<12;i++) rect(c,Math.sin(i*45)*t*64,Math.cos(i*45)*t*56+t*t*55,4,5,'#ffd289');
  }
  c.restore();
}

// The cabinets, wheel and terminals cast shadows in the room render.
// Only changing parts and indicator lights are composited at runtime.
function controls(c: Context, g: Game) {
  const danger = g.devices.monitorOn ? g.devices.hatchThreats : undefined;
  for (const [index, {id, p, face}] of fixtures.entries()) {
    c.save();
    c.transform(1,-.5,0,1,face.x,face.y);
    const nearby = dist(g.player.pos,p)<1.6 || g.ventilation.order===id;
    const pulse = .66 + .3*Math.sin(g.time*4);
    const ready = id === 'tools' ? !g.devices.toolsEmpty : id === 'duct' ? g.ventilation.ductEnabled && !g.cargo.carried :
      id === 'monitor' ? !g.devices.monitorOn : id === 'valve' ? !g.bay.machineDelay('purge') : true;
    if (ready && !g.ventilation.changingFloor) {
      const ladder = id === 'exit' || id === 'duct';
      edgePulse(c, seconds(g.time) + .64 * (index + 1), ladder ? 27 : 34, ladder ? 11 : 24, '#7ff5dc', Number(nearby));
    }
    if (id === 'exit' || id === 'duct') {
      const color = danger ? danger[id] ? '#ff5037' : '#53ffe8' : '#ffc368';
      rect(c,-23,-3,46,6,color);
      if (danger) pool(c,0,0,52,color+'99');
    } else if (id === 'tools' && !g.devices.toolsEmpty) {
      // Hexagonal hardware resting on the open work tray.
      c.transform(1,0,1,1,0,-6);
      for (let k=5; k>=0; k--) {
        c.beginPath();
        for (let i=0; i<6; i++) c.lineTo(15*Math.cos(i*Math.PI/3), k+15*Math.sin(i*Math.PI/3));
        c.closePath();
        c.arc(0,k,6,0,Math.PI*2);
        c.fillStyle=k===0 ? '#ffd580' : '#a35922';
        c.fill('evenodd');
      }
    } else if (id==='monitor') {
      if (danger) {
        for (const [i,hot] of [danger.exit,danger.duct].entries()) {
          const col=hot?'#ff7754':'#80ffe3';
          label(c,i?'10':'09',-13,-5+i*24,19,col);
          rect(c,8,-20+i*24,18,14,col);
        }
      } else {
        for (let i=0;i<4;i++) rect(c,-26,-19+i*11,51-i*8,4,'#49ebdb');
      }
      rect(c,-31,Math.sin(g.time*2)*24,62,2,'#acffff77');
      pool(c,0,0,63,'#57ffe838');
    } else if (id==='valve') {
      const col=g.devices.steamPrimed?'#66ffdf':'#ffb060';
      c.beginPath();
      c.arc(0,0,6,0,Math.PI*2);
      c.fillStyle=col;
      c.fill();
      if (g.devices.steamPrimed) pool(c,0,0,57,'#66ffdfac');
    }
    if (nearby && !g.ventilation.changingFloor) {
      c.globalAlpha *= pulse;
      pool(c,0,0,82,'#79ffed63');
    }
    c.restore();
  }
}

function elbow(c: Context, g: Game, rotor: number) {
  const { radius } = duct.bend;
  const offset = radius - (radius+.715)/Math.SQRT2;
  const hub = at(pt(duct.bend.x+offset,duct.bend.y+offset), .984);
  drawExtractor(c,hub,.8,rotor,!g.props.power,true);
  junction(c,g);
  const led = at(pt(1.217,5.29),1.528);
  pool(c,led.x,led.y,123,'#4de9ff36');
  pool(c,-20,-232,98,'#ffb25b2c');
  if (!g.props.power) return;
  // Backlit dust follows the intake. Stop with the extractor.
  for (let i=0; i<31; i++) {
    const t=(rotor*.33+i*.618)%1, r=16+83*t;
    const a=rotor*.56+i*3.4;
    const size = 1.5+(i%3)*.65;
    c.globalAlpha = .67*Math.sin(t*Math.PI);
    rect(c,hub.x+r*Math.cos(a),hub.y+r*.68*Math.sin(a)+t*60,size,size,'#dcffff');
  }
  c.globalAlpha=1;
}

export function drawVentilation(c: Context, camera: RoomCamera, g: Game, rotor: number, shell: ImageBitmap | HTMLImageElement, drawRen: () => void) {
  const f = ventFrame(camera);
  c.save();
  c.translate(f.x,f.y);
  c.scale(f.s,f.s);
  c.drawImage(shell,pivot.u-origin.u-shell.width/2,pivot.v-origin.v-shell.height/2);
  elbow(c,g,rotor);
  for(const a of fans) drawExtractor(c,a,duct.radius,rotor,!g.props.power);
  controls(c,g);
  const place = (p: Point) => at(ductPosition(p));
  const ren = place(g.ventilation.changingFloor ? g.passages.transit?.id==='duct'?relay.duct:relay.exit : g.player.pos);
  if (!g.ventilation.changingFloor) {
    c.save();
    c.setLineDash([9,13]);
    c.lineWidth=5;
    c.strokeStyle='#8cffe6cc';
    c.beginPath(); c.moveTo(ren.x,ren.y);
    for(const q of g.player.route) { const a=place(q); c.lineTo(a.x,a.y); }
    c.stroke();
    c.restore();
    const end = g.player.route.at(-1);
    if(end) {
      c.save(); floor(c,place(end));
      c.beginPath(); c.arc(0,0,29,0,2*Math.PI);
      c.strokeStyle='#b9ffeb'; c.lineWidth=4; c.stroke();
      c.restore();
    }
  }
  if(g.hatch.flashlight && g.hatch.hatchOpen) {
    const a=at(g.hatch.flashlight);
    pool(c,a.x,a.y,95,'#ffec93ee');
  }
  c.save();
  floor(c,ren);
  c.globalAlpha = Math.max(0,1-(relayDepth+g.ventilation.ladderHeight)*1.6);
  pool(c,0,0,54,'#020913f5');
  c.restore();
  c.translate(ren.x,ren.y);
  drawRen();
  c.restore();
}
