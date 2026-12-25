import { expect, it } from 'vitest';
import entry from '../../../art/komachi-room/entrance/entry.json';
import { heightUnit } from '../../../src/pages/lab/camera';
import { exitSign, marker, sideDoor } from '../../../src/pages/home/exit-controls';
import { rooms } from '../../../src/pages/home/route';
import { framing, offsets } from '../../../src/pages/home/transit';

it.each([[320,354],[390,616],[844,350],[1150,600]])('keeps projected exit labels in the %i × %i canvas', (w,h) => {
  rooms.forEach((room,i)=>{
    const view=framing(i,w,h);
    const {scale}=view;
    for(const exit of room.exits) {
      const sign=exitSign(i,exit,scale);
      expect(sign.label).toBe((rooms[exit.to]?.title ?? 'Лифт').toUpperCase());
      expect(sign.slope).toBe(sideDoor(i,exit) ? -.5 : .5);
      const x=w/2+(offsets[i].x+sign.x-view.x)*scale;
      const y=(h-42)/2+(offsets[i].y+sign.y-view.y)*scale;
      const half=(sign.half+(sign.label==="ХОЛЛ" ? 9 : 0))*sign.size*scale;
      const extent=half/2+20*sign.size*scale;
      expect(Math.min(x-half,w-x-half,y-extent,h-y-extent),room.title+' → '+sign.label).toBeGreaterThan(0);
    }
  });
});

it('keeps the lobby sign on the dining entrance lintel at every zoom', () => {
  const exit=rooms[2].exits.find(e=>e.to===3)!;
  const [u,v]=marker(2,exit);
  for (const scale of [.14,.18,.4,1]) {
    const sign=exitSign(2,exit,scale);
    expect(v+(sign.x-u)*sign.slope-sign.y).toBeCloseTo(entry.height*heightUnit);
  }
});
