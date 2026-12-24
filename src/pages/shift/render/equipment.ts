import { fixtures, machines, machineIds, cardMount, steam, Game, pt } from '../../../entities/shift';
import { extractor as fanAsset } from '../warehouseKit.json';
import type { SurfaceLayer } from './surface';
import type { AssetsLayer } from './assets';
import type { WorkshopLayer } from './workshop';
import type { FixturesLayer } from './fixtures';
import type { PaintLayer } from './paint';

export type EquipmentLayer = ReturnType<typeof createEquipmentLayer>;

type Inputs = {
  surfaceLayer: SurfaceLayer;
  assets: AssetsLayer;
  workshopLayer: WorkshopLayer;
  fixturesLayer: FixturesLayer;
  paintLayer: PaintLayer;
};

export function createEquipmentLayer(inputs: Inputs) {
  const { assets } = inputs;
  const { screen, camera, ease, amber, mint, output } = inputs.surfaceLayer;
  const { fanMount, steamMount } = assets;
  const { motion, extractor, activeEdges } = inputs.workshopLayer;
  const { gripEdges, lamp } = inputs.fixturesLayer;
  const { line, glow } = inputs.paintLayer;

  // Use the wall's local plane and depth before drawing the moving glass.
  function drawCabinet(g: Game) {
    const a = screen(cardMount.p, cardMount.height), s = camera.s;
    output.c.save();
    output.c.translate(a.x,a.y);
    output.c.transform(-96*s,48*s,0,-117.58*s,0,0);
    output.c.clip(assets.cabinetMask);
    output.c.scale(-1/96,-1/117.58);
    output.c.beginPath();
    output.c.rect(-35,-49,70,98);
    output.c.clip();
    if (!g.bay.cabinet.empty) {
      // Suspended laminated pass, contact chip, stripe and serial.
      output.c.fillStyle = '#d9c9a6';
      output.c.beginPath();
      output.c.roundRect(-22,-29,44,61,4);
      output.c.fill();
      output.c.fillStyle = '#ce8434';
      output.c.fillRect(-22,-24,44,11);
      output.c.fillStyle = '#172831';
      output.c.fillRect(-22,-13,44,4);
      output.c.fillRect(-17,0,12,14);
      output.c.fillStyle = '#e5aa4a';
      output.c.fillRect(-16,1,10,12);
      output.c.fillStyle = '#193341';
      output.c.fillRect(-16,6,10,1);
      output.c.font = 'bold 18px monospace';
      output.c.textAlign = 'center';
      output.c.fillText('09',8,13);
      for(let i=0; i<10; i++) output.c.fillRect(-16+3.4*i,20,i%3===0 ? 2.5 : 1,7);
      output.c.fillStyle = '#778d99';
      output.c.fillRect(-6,-38,12,16);
      output.c.fillStyle = '#dbe6e6';
      output.c.fillRect(-4,-37,8,4);
    }
    const cue = motion.cue('cabinet');
    const slide = 100*ease(g.bay.cabinetOpen) + 7*cue*(1-g.bay.cabinetOpen);
    output.c.translate(0,-slide);
    const glass = output.c.createLinearGradient(-34,-48,34,48);
    for (const [t,color] of [[0,'#83bdce59'],[.33,'#87d2e136'],[.34,'#c7fcff69'],
      [.42,'#e1ffff50'],[.43,'#5d9bb734'],[1,'#0e354e77']] as const) glass.addColorStop(t,color);
    output.c.fillStyle = glass;
    output.c.fillRect(-35,-49,70,98);
    output.c.strokeStyle = '#84aab5';
    output.c.lineWidth = 3;
    output.c.strokeRect(-34,-48,68,96);
    output.c.fillStyle = '#253943';
    output.c.fillRect(-35,34,70,14);
    output.c.fillStyle = '#a1aeb5';
    output.c.fillRect(-19,36,38,5);
    output.c.restore();
    if (fixtures.cabinet.ready(g) && !g.bay.cabinet.collecting)
      gripEdges('cabinet', screen(cardMount.p, cardMount.height - .32 * (1 - g.bay.cabinetOpen)), -.5, 23, 11);
    const light = fixtures.cabinet.light(g, cue);
    if (light) {
      // Stay on the handle, or the bottom of the card if the glass is open.
      const y = Math.max(29,38-slide);
      const latch = (x: number) => pt(a.x+x*s, a.y+(y-x*.5)*s);
      output.c.save();
      const transform = output.c.getTransform();
      output.c.translate(a.x,a.y);
      output.c.transform(-96*s,48*s,0,-117.58*s,0,0);
      output.c.clip(assets.cabinetMask);
      output.c.setTransform(transform);
      lamp(latch(-19), latch(19), light, 6, 70);
      output.c.restore();
    }
  }

  function sortingLine(g: Game) {
    const s = camera.s;
    if (g.bay.beltProgress < 1) {
      const z = .98 + (g.bay.beltProgress * 4 % 1) * .94;
      line(screen(pt(1.03,-2.27),z),screen(pt(2.97,-2.27),z),'#ffb161bb',s*6);
    }
    drawCabinet(g);
  }

  function bayEquipment(g: Game) {
    const s = camera.s;
    const fan = screen(fanMount.p, fanMount.height);
    output.c.save();
    const previous = output.c.getTransform();
    output.c.translate(fan.x, fan.y);
    output.c.transform(-96*s, 48*s, 0, -117.58*s, 0, 0);
    output.c.clip(assets.fanMask);
    output.c.setTransform(previous);
    extractor('bay', motion.rotor - g.bay.steamLeft * Math.PI / (2 * fanAsset.speed), output.standby);
    output.c.restore();
    sortingLine(g);
    // Light the actual moving switches, strips and monitor glass in their wall planes.
    for (const id of machineIds) {
      const m = machines[id], a = screen(m.panel, m.height);
      const active = id === 'purge' ? !!g.bay.steamLeft : id === 'belt' && g.bay.beltProgress < 1;
      const fixture = fixtures[id];
      const cue = motion.cue(id);
      const light = fixture.light(g, cue);
      const color = active ? amber : fixture.ready(g) ? mint : '#394651';
      const slope = m.face === 'x' ? -.5 : .5;
      output.c.save();
      output.c.translate(a.x,a.y);
      output.c.transform(s, slope*s, 0, s, 0, 0);
      output.c.fillStyle = color;
      if (id === 'relay') {
        for (let j=0; j<3; j++) {
          output.c.fillStyle = g.bay.radioCut ? '#303e4d' : (j === Math.floor(g.time*5)%3 ? '#eaffff' : mint);
          output.c.fillRect(-22+16*j,g.bay.radioCut ? 9 : -9,11,11);
        }
      } else if (id === 'belt') {
        output.c.fillStyle = active ? '#703415' : '#093a42';
        output.c.fillRect(-33,-21,66,42);
        output.c.fillStyle = color;
        for (let j=0; j<4; j++) {
          const width = 17 + 34 * (.5+.5*Math.sin(g.time*4+j*9));
          output.c.fillRect(-27,-15+8*j,width,4);
        }
      } else if (id === 'purge') {
        output.c.fillRect(-15,-6,30,12);
        output.c.fillStyle = '#fcf2d4';
        output.c.fillRect(active ? 5 : -13+4*cue,-7,8,14);
      } else {
        output.c.fillRect(-15,20,30,7);
        if (g.bay.cacheEmpty) {
          output.c.fillStyle = '#071523';
          output.c.fillRect(-25,-40,50,59);
          output.c.fillStyle = '#435465';
          output.c.fillRect(-21,9,42,6);
        }
      }
      if (fixture.ready(g)) {
        if (id === 'cache') output.c.translate(0, 23);
        activeEdges(id, id === 'belt' ? 34 : 24, id === 'belt' ? 20 : 12);
      }
      output.c.restore();
      if (light) {
        const y = id === 'cache' ? 23 : id === 'belt' ? 21 : id === 'relay' ? -4 : 0;
        const edge = (x: number) => pt(a.x+x*s, a.y+(y+x*slope)*s);
        lamp(edge(-22), edge(22), light, 6, 78);
      }
    }
    if (g.bay.steamLeft) {
      output.c.save();
      const at = screen(steamMount.p, steamMount.height);
      const previous = output.c.getTransform();
      output.c.translate(at.x, at.y);
      output.c.transform(-96*s,48*s,0,-117.58*s,0,0);
      output.c.clip(assets.steamMask);
      output.c.setTransform(previous);
      output.c.globalAlpha *= Math.min(1,g.bay.steamLeft*2);
      // Jets follow the physical slots. The visible curtain spans the sight cut.
      const pitch = (steam.to-steam.from)/5;
      for (let j=0; j<5; j++) {
        const y = steam.from+(j+.5)*pitch;
        const base = screen(pt(steam.x,y),.04);
        line(screen(pt(steam.x,y-.17),.04),screen(pt(steam.x,y+.17),.04),'#c4f7ff',5*s);
        glow(base,48*s,'#d7faffc4');
        for (let i=0; i<10; i++) {
          const t = (g.time*1.14+i/10+j*.367)%1;
          const p = screen(pt(steam.x+.09*Math.sin(i*3+t*4),y+.14*t*Math.cos(i*17+j+t*5)), .08+t*2.13);
          output.c.save();
          output.c.globalAlpha *= 1-t*t;
          glow(p,(28+68*t)*s,'#ccf1ff97');
          output.c.restore();
        }
      }
      output.c.restore();
    }
  }

  return { bayEquipment };
}
