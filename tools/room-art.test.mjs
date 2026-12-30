import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const art = new URL('../art/', import.meta.url);
const read = file => readFileSync(new URL(file, art));

// Check the exported layers with Node alone. CI doesn't install Blender or Pillow.
function size(file) {
  const data = read(file);
  if (file.endsWith('.png')) {
    assert.equal(data.toString('ascii', 12, 16), 'IHDR', file);
    assert.equal(data[24], 8, file + ' must use 8-bit depth samples');
    return [data.readUInt32BE(16), data.readUInt32BE(20)];
  }
  assert.equal(data.toString('ascii', 8, 12), 'WEBP', file);
  switch (data.toString('ascii', 12, 16)) {
    case 'VP8X': return [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1];
    case 'VP8 ': return [data.readUInt16LE(26) & 16383, data.readUInt16LE(28) & 16383];
    case 'VP8L': {
      const bits = data.readUInt32LE(21);
      return [(bits & 16383) + 1, ((bits >>> 14) & 16383) + 1];
    }
    default: assert.fail('Unknown WebP header in ' + file);
  }
}

const layers = {
  room: ['depth.png', 'standby.webp'],
  receivingWatch: ['receivingWatchDepth.png'],
  ventilation: ['ventilationDepth.png'],
  platform: ['railing.webp'],
  case: ['caseDepth.png'],
  gate: ['gateDepth.png'],
  cart: ['cartDepth.png'],
  behind: ['behindDark.webp'],
  receivingFrame: ['receivingLeaf.webp', 'receivingPassage.webp'],
};

for (const [base, files] of Object.entries(layers)) {
  test('matching layer dimensions for ' + base, () => {
    const expected = size('shift/' + base + '.webp');
    for (const file of files) assert.deepEqual(size('shift/' + file), expected, file);
  });
}

test('only the receiving bay needs a separate curb over the floor', () => {
  const files = readdirSync(new URL('shift/', art));
  assert.ok(files.includes('receivingWall.webp'));
  assert.ok(!files.includes('receivingHallCurb.webp'), 'the hall lip belongs behind the moving barrel');
});

test('each mission room has registered colour, depth and framing', () => {
  const { rooms } = JSON.parse(read('../src/entities/shift/model/architecture.json'));
  const exports = { hall: 'room', bay: 'receivingWatch' };
  assert.deepEqual(Object.keys(exports).sort(), Object.keys(rooms).sort());
  for (const name of Object.values(exports)) {
    assert.ok(layers[name].some(file => file.endsWith('.png')), name);
    read('shift/' + name + '.bounds.json');
  }
});

test('framing stays within the render relative to its pivot', () => {
  const centered = new Set(['ventilation', 'platform']);
  const names = new Set(['room', 'receivingWatch', ...centered]);
  for (const file of readdirSync(new URL('shift/', art))) {
    if (file.endsWith('.bounds.json')) names.add(file.slice(0, -'.bounds.json'.length));
  }
  for (const name of names) {
    const [w,h] = size('shift/' + name + '.webp');
    const { left, top, right, bottom } = JSON.parse(read('shift/' + name + '.bounds.json'));
    const x = centered.has(name) ? w/2 : 0, y = centered.has(name) ? h/2 : 0;
    assert.ok([left, top, right, bottom].every(Number.isFinite), name);
    assert.ok(-x <= left && left < right && right <= w-x, name + ' horizontal bounds');
    assert.ok(-y <= top && top < bottom && bottom <= h-y, name + ' vertical bounds');
  }
});

for (const [fileName,key] of [['komachi','room'],['kitchen','kitchen']]) {
  test(fileName+' colour and depth share the plan projection with unclipped bounds', () => {
    const {columns,rows} = JSON.parse(read('../src/pages/lab/komachi.json'))[key];
    const {tilePx:[w,h]} = JSON.parse(read('komachi-room/manifest.json'));
    const expected = [192+(columns+rows)*w/2, 527+(columns+rows)*h/2+96];
    for (const file of [fileName+'.webp',fileName+'Depth.png']) {
      assert.deepEqual(size('komachi-room/'+file),expected);
    }
    const {left,top,right,bottom} = JSON.parse(read('komachi-room/'+fileName+'.bounds.json'));
    assert.ok(0 < left && left < right && right < expected[0]);
    assert.ok(0 < top && top < bottom && bottom < expected[1]);
  });
}

test('all layers of the service door fit the same uncropped portrait camera', () => {
  const {serviceDoor:{frame,anchor,span}} = JSON.parse(read('../src/pages/lab/komachi.json'));
  assert.equal(anchor[0]-span*64,frame[0]/2);
  for (const base of ['komachi-room/serviceFrame','komachi-room/serviceLeaf','komachi-room/servicePassage',
    'komachi-room/diningFrame','komachi-room/diningLeaf']) {
    assert.deepEqual(size(base+'.webp'),frame);
    assert.deepEqual(size(base+'Depth.png'),frame);
    const {left,top,right,bottom} = JSON.parse(read(base+'.bounds.json'));
    assert.ok(left>0 && top>0 && right<frame[0] && bottom<frame[1]);
  }
});

test('each kitchen clip has four complete chef sheets', () => {
  const counts = {shift:17,serve:49,work:24,simmer:24,greens:32,noodles:24};
  for (const [clip,n] of Object.entries(counts)) for (const angle of [0,90,180,270]) {
    assert.deepEqual(size('komachi-chef/crew/'+clip+'_'+angle+'.webp'),[264*8,348*Math.ceil(n/8)]);
  }
});

test('lobby layers fit the expandable floor plan', () => {
  const {columns,rows} = JSON.parse(read('../src/pages/home/lobby.json'));
  const dimensions = [192+128*(columns+rows),623+64*(columns+rows)];
  for (const file of ['lobby.webp','lobbyDepth.png']) assert.deepEqual(size('home/'+file),dimensions);
  const {left,top,right,bottom}=JSON.parse(read('home/lobby.bounds.json'));
  assert.ok(left>0 && top>0 && right<dimensions[0] && bottom<dimensions[1]);
});

test('Komachi actor depth covers every cell in the matching animation sheets', () => {
  for (const angle of [0,90,180,270]) {
    for (const kind of ['shift','greens','work','noodles','serve','simmer']) {
      const [w,h] = size('komachi-chef/crew/'+kind+'_'+angle+'.webp');
      assert.deepEqual(size('komachi-depth/'+kind+'_'+angle+'.png'),[w*2/3,h*2/3]);
    }
    for (const kind of ['mechanic','courier']) {
      const [w,h] = size('komachi-visitors/'+kind+'_0_'+angle+'.webp');
      assert.deepEqual(size('komachi-depth/'+kind+'_'+angle+'.png'),[w*4,h]);
    }
  }
  assert.deepEqual(size('komachi-depth/door_0.png'),[512,608]);
  for (let step=1;step<=6;step++) {
    assert.deepEqual(size('komachi-depth/door_'+step+'.png'),size('komachi-cold/door/door_0_'+step+'.png'));
  }
});

test('underfloor duct, rim and sliding grille fit their shared projection', () => {
  const {shaft,hatch,planter} = JSON.parse(read('../src/pages/home/duct.json'));
  for (const [name,frame] of [['homeDuct',shaft],['ventRim',hatch],['ventGrate',hatch],['ventPlanter',planter]]) {
    assert.deepEqual(size('home/'+name+'.webp'),frame);
    assert.deepEqual(size('home/'+name+'Depth.png'),frame);
    const {left,top,right,bottom}=JSON.parse(read('home/'+name+'.bounds.json'));
    assert.ok(left>0 && top>0 && right<frame[0] && bottom<frame[1],name);
  }
});

test('quarters layers fit the shared floor and landing projection', () => {
  const { rows } = JSON.parse(read('../src/pages/home/quarters.json'));
  const { landing, passage } = JSON.parse(read('../src/pages/lab/komachi.json'));
  const total = landing.x - passage.x + rows;
  const frame = [192 + 128 * total, 623 + 64 * total];
  assert.deepEqual(size('home/quarters.webp'), frame);
  assert.deepEqual(size('home/quartersDepth.png'), frame);
  const { left, top, right, bottom } = JSON.parse(read('home/quarters.bounds.json'));
  assert.ok(left > 0 && top > 0 && right < frame[0] && bottom < frame[1]);
});

test('movable locker leaf and stool stay within the same camera frame', () => {
  for (const id of ['homeStool', ...Array.from({ length: 9 }, (_, i) => 'locker' + i)]) {
    const layer = 'home/' + id;
    assert.deepEqual(size(layer+'.webp'), [384,384]);
    assert.deepEqual(size(layer+'Depth.png'), [384,384]);
    const { left, top, right, bottom } = JSON.parse(read(layer+'.bounds.json'));
    assert.ok(left>0 && top>0 && right<384 && bottom<384, id);
  }
});

test('both public lift stops use an uncropped cabin and a shared set of leaves', () => {
  const {cabin,landing,doors}=JSON.parse(read('../src/pages/home/transfer.json'));
  const dimensions=({columns,rows})=>[192+128*(columns+rows),623+64*(columns+rows)];
  for(const [name,frame] of [['liftCabin',dimensions(cabin)],['transferDeck',dimensions(landing)],['liftLeaves',[doors.width,doors.height]]]) {
    const prefix='home/'+name;
    assert.deepEqual(size(prefix+'.webp'),frame);
    assert.deepEqual(size(prefix+'Depth.png'),frame);
    const {left,top,right,bottom}=JSON.parse(read(prefix+'.bounds.json'));
    assert.ok(left>0 && top>0 && right<frame[0] && bottom<frame[1],name);
  }
});

test('title poster matches the first full frame of the looping meal', () => {
  const loop = read('home/renMeal.webp');
  const poster = read('home/renMealStart.webp');
  const plan = JSON.parse(read('../src/pages/home/title-scene.json'));
  assert.deepEqual(size('home/renMeal.webp'), plan.actor);
  for (const layer of ['titleStall.webp', 'titleStallDepth.png']) {
    assert.deepEqual(size('home/'+layer), plan.size);
  }
  const {left,top,right,bottom} = JSON.parse(read('home/titleStall.bounds.json'));
  assert.ok(left>0 && top>0 && right<plan.size[0] && bottom<plan.size[1]);
  const [x,y] = plan.seat.map((v,i)=>v-plan.feet[i]);
  assert.ok(x>=0 && y>=0 && x+plan.actor[0]<=plan.size[0] && y+plan.actor[1]<=plan.size[1]);
  assert.deepEqual(size('home/renMealStart.webp'), size('home/renMeal.webp'));
  assert.equal(loop.toString('ascii', 30, 34), 'ANIM');
  assert.equal(loop.readUInt16LE(42), 0);
  assert.equal(loop.toString('ascii', 44, 48), 'ANMF');
  assert.ok(loop.subarray(68, 52 + loop.readUInt32LE(48)).equals(poster.subarray(poster.indexOf('ALPH'))));
});

test('the departing guest carries the runner case instead of chopsticks',()=>{
  const mesh=read('home/contact.bin');
  const end=4+14*mesh.readUInt32LE(0);
  const joints=new Set();
  for(let i=4;i<end;i+=14) joints.add(mesh[i+9]);
  assert.deepEqual([...joints].sort((a,b)=>a-b),[...Array(15).keys(),19]);
  assert.equal((mesh.length-end)%6,0);
});

test('sorting decks and movable props have matching Shift colour and Z passes', () => {
  const root = 'shift/sorting/';
  const plan = JSON.parse(readFileSync(new URL('../src/pages/shift/sorting/layout.json', import.meta.url)));
  const parts = JSON.parse(read(root+'parts.json'));
  const {channel,exception}=plan.line;
  const {rack,terminal}=plan.rooms.vault;
  const [rx,ry]=exception.at(-1);
  assert.deepEqual(parts.carriage.at,[rx,rack.slot[1],channel.level]);
  assert.deepEqual(parts.requestLight.at.slice(0,2),terminal.panel);
  assert.deepEqual(parts.jaw_1.at,[rx,ry-.51,.7]);
  assert.deepEqual(parts.jaw1.at,[rx,ry+.51,.7]);
  for(const name of ['carriage','requestLight','jaw_1','jaw1'])assert.equal(parts[name].room,'vault');
  for(const y of [ry-1,ry-2])assert(channel.grates.some(([a,b])=>a===rx && b===y));
  const [wallX,wallY]=exception[1];
  for (const [name,side] of [['port_1',-1],['port1',1]]) {
    assert.deepEqual(parts[name].at,[wallX+channel.shutterOffset,wallY+side*.26,channel.level]);
  }
  for (const variant of ['opticsPass','opticsReject']) {
    assert.deepEqual(parts[variant],parts.optics);
    assert.notDeepEqual(read(root+variant+'.webp'),read(root+'optics.webp'));
  }
  assert.deepEqual(parts.indicator.at.slice(0,2),plan.controls.disconnect);
  assert.deepEqual(parts.indicatorLocked,parts.indicator);
  assert.notDeepEqual(read(root+'indicator.webp'),read(root+'indicatorLocked.webp'));
  assert.deepEqual(parts.turnArm.at,[plan.turnstile[0],plan.turnstile[1]+.18,.89]);
  assert.deepEqual(plan.controls.scan,[plan.line.crawl[0],plan.line.crawl[1]+1]);
  assert.deepEqual(parts.cctv.at.slice(0,2),plan.observation.lens.slice(0,2));
  assert.deepEqual(parts.tally.at,plan.observation.monitor);
  for (const name of ['cctv','tally']) {
    assert.deepEqual(parts[name+'Live'],parts[name]);
    assert.deepEqual(read(root+name+'LiveDepth.png'),read(root+name+'Depth.png'));
    assert.notDeepEqual(read(root+name+'Live.webp'),read(root+name+'.webp'));
  }
  assert.equal(parts.cover.at[2],plan.line.height);
  assert.deepEqual(parts.dispatch.at,[...plan.line.district,channel.level]);
  assert(Math.abs(parts.optics.at[0] - (plan.line.scanner-plan.line.scanTravel)) < 1e-4);
  assert.deepEqual(size(root+'shaft.webp'), [plan.shaft.size,plan.shaft.size]);
  for (const id of [...Object.keys(plan.rooms),'vaultFront']) {
    for (const ext of ['.webp', 'Dark.webp', 'Depth.png'])
      assert.deepEqual(size(root+id+ext), plan.raster);
    const {left, top, right, bottom} = JSON.parse(read(root+id+'.bounds.json'));
    assert.ok(left>0 && top>0 && right<plan.raster[0] && bottom<plan.raster[1]);
  }
  for (const [name, part] of Object.entries(parts)) {
    assert.ok(plan.rooms[part.room] && part.at.length===3);
    for (const ext of ['.webp','Depth.png']) assert.deepEqual(size(root+name+ext),[384,384]);
  }
});

test('vault entrances align with open paths across the two catwalks', () => {
  const plan = JSON.parse(readFileSync(new URL('../src/pages/shift/sorting/layout.json', import.meta.url)));
  const routes = JSON.parse(readFileSync(new URL('../src/pages/sorting/layout.json', import.meta.url)));
  const contains = (rects,x,y) => rects.some(([l,r,t,b])=>x>=l && x<=r && y>=t && y<=b);
  const doors = [];
  for (const [l,r,t,b] of routes.store) {
    for(let x=l;x<=r;x++) for(let y=t;y<=b;y++) {
      if (!contains(routes.bridge,x,y+1)) continue;
      if (!plan.closedEdges.some(([[u,v],[p,q]])=>x===u && x===p && v===y+1 && q===y))
        doors.push([x,y]);
    }
  }
  assert.deepEqual(doors,[[1,-5],[-3,-1]]);
  assert.deepEqual(routes.vent,[plan.rooms.sorting.hatch,plan.rooms.vault.hatch]);
});
