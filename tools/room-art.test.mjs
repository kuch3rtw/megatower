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

test('Komachi colour and depth share the plan projection with unclipped bounds', () => {
  const {room:{columns,rows}} = JSON.parse(read('../src/pages/lab/komachi.json'));
  const {tilePx:[w,h]} = JSON.parse(read('komachi-room/manifest.json'));
  const expected = [192+(columns+rows)*w/2, 527+(columns+rows)*h/2+96];
  for (const file of ['komachi.webp','komachiDepth.png']) {
    assert.deepEqual(size('komachi-room/'+file),expected);
  }
  const {left,top,right,bottom} = JSON.parse(read('komachi-room/komachi.bounds.json'));
  assert.ok(0 < left && left < right && right < expected[0]);
  assert.ok(0 < top && top < bottom && bottom < expected[1]);
});

test('all layers of the service door fit the same uncropped portrait camera', () => {
  const {serviceDoor:{frame,anchor,span}} = JSON.parse(read('../src/pages/lab/komachi.json'));
  assert.equal(anchor[0]-span*64,frame[0]/2);
  for (const base of ['komachi-room/serviceFrame','komachi-room/serviceLeaf','komachi-room/servicePassage']) {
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
