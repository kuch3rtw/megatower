import type { receivingSign } from './receiving-sign';
import { extractor as fan } from './warehouseKit.json';
import { fixed, pt, seconds, type Game, type Point } from '../../entities/shift';
import { heightUnit } from './projection';
import { PropMotion } from './props';

export function edgePhase(time: number, cue = 0) {
  const phase = time % 3.75;
  return Math.max(cue, Math.sin(Math.PI * Math.min(1, phase / .9)) ** 2);
}

// Coordinates are local to the screen, handle or switch that accepts the tap.
export function edgePulse(c: CanvasRenderingContext2D, time: number, w: number, h: number, tint: string, cue = 0,
  shape: 'sides' | 'corners' = 'sides') {
  const pulse = edgePhase(time, cue);
  c.save();
  c.globalAlpha *= .64 + .36 * pulse;
  c.lineWidth = 3.5 + 1.5 * pulse;
  c.strokeStyle = pulse > .75 ? '#e5fff9' : tint;
  const gap = 6 * (1 - pulse);
  c.beginPath();
  for (const side of [-1, 1]) {
    if (shape === 'corners') {
      const x = side * (w - gap * .5);
      for (const end of [-1, 1]) {
        const y = end * (h - gap * .5);
        c.moveTo(x - side * 22, y);
        c.lineTo(x, y);
        c.lineTo(x, y - end * 22);
      }
      continue;
    }
    const x = side * (w + gap);
    c.moveTo(x - side * 8, -h);
    c.lineTo(x, -h);
    c.lineTo(x, h);
    c.lineTo(x - side * 8, h);
  }
  c.save();
  c.lineWidth += 3;
  c.strokeStyle = '#041422b8';
  c.stroke();
  c.restore();
  c.stroke();
  c.restore();
}

export function makeWorkshop(
  context: () => CanvasRenderingContext2D,
  camera: { s: number },
  screen: (p: Point, z?: number) => Point,
  line: (a: Point, b: Point, color: string, w?: number) => void,
  dot: (p: Point, r: number, color: string) => void,
  glow: (p: Point, r: number, color: string) => void,
  ring: (p: Point, r: number, color: string, w?: number) => void,
  ease: (t: number) => number,
) {
  let standby = false;
  const mint = '#7ff5dc',
    amber = '#ffca76';
  const motion = new PropMotion();
  const at = (x: number, y: number, z: number) => screen(pt(x, y), z);

  // Both fans rotate in the YZ plane under stationary protection rings.
  function extractor(room: keyof typeof fan.mounts, time: number, standby = false) {
    const c = context();
    const { x, y, height } = fan.mounts[room];
    const center = at(x + fan.faceOffset, y, height);
    const s = camera.s * fan.radius;
    drawExtractor(c, center, s, time, standby);
  }

  // The wall sign and its mounting sit above the sloping top edge of the
  // locker. Measure along the wall in room pixels, before finger padding.
  function wallTarget(p: Point): 'locker' | null | undefined {
    const top = lockerPoint(0, 2.4, 0);
    const u = (p.x - top.x) / camera.s;
    const v = (p.y - top.y) / camera.s + u * .5;
    if (u >= -270 && u <= 56 && v >= -165 && v < 0) return null;
    // Keep the entire door selectable down to its kick plate.
    if (u <= 0 && u >= -.889 * 96 && v >= 0 && v <= (2.4 - .078) * heightUnit) return 'locker';

    const { x, y, height } = fan.mounts.hall;
    const center = at(x + fan.faceOffset, y, height);
    const dx = (p.x - center.x) / camera.s;
    const dy = (p.y - center.y) / camera.s + dx * .5;
    if (Math.hypot(dx / 96, dy / heightUnit) <= fan.radius) return null;
  }

  function lockerPoint(u: number, z: number, angle = motion.angle, out = 0.0) {
    return at(
      0.535 + u * Math.sin(angle) + out * Math.cos(angle),
      3.56 + u * Math.cos(angle) - out * Math.sin(angle),
      z,
    );
  }
  // Stagger the invitation to interact across each room.
  const offsets = {
    locker: 0, radio: 1, light: 2, cart: 3, barrel: 4, computer: 3.5,
    door: 1.5, case: 2.5, rail: .5, lift: 1.25, tunnel: 3.75,
    cabinet: 0, purge: 1, relay: 2, belt: 3, cache: 4, duct: 2.5,
  };
  function activeEdges(id: keyof typeof offsets, w: number, h: number, tint = mint) {
    edgePulse(context(), motion.displayTime + offsets[id] * .75, w, h, tint, motion.cue(id));
  }

  // Local coordinates on the projected glass. The emitter can be offset
  // from the centre when the display stands proud of the door.
  function hologram(tint: string, emitterX = 0, emitterY = 47, half = 54) {
    const c = context();
    const beam = c.createLinearGradient(0, 20, 0, emitterY);
    beam.addColorStop(0, tint + '12');
    beam.addColorStop(1, tint + '70');
    c.beginPath();
    for (const [x, y] of [[2 - half, 20], [half - 2, 20], [emitterX + 20, emitterY], [emitterX - 20, emitterY]])
      c.lineTo(x, y);
    c.fillStyle = beam;
    c.fill();
    c.fillStyle = tint;
    c.fillRect(emitterX - 21, emitterY - 1, 42, 3);
    glow(pt(0, 15), 66, tint + '42');
    c.fillStyle = '#04252cd9';
    c.fillRect(-half, -20, half * 2, 40);
    c.strokeStyle = tint + 'bd';
    c.lineWidth = 2;
    c.strokeRect(-half, -20, half * 2, 40);
    c.fillStyle = tint + '22';
    for (let y = -16; y < 20; y += 6) c.fillRect(1 - half, y, 2 * half - 2, 1.5);
  }

  // Three columns per letter keep the diodes distinct at warehouse scale.
  const lockerGlyphs = {
    П: [7, 5, 5, 5, 5], У: [5, 5, 7, 1, 7], С: [7, 4, 4, 4, 7],
    Т: [7, 2, 2, 2, 2], О: [7, 5, 5, 5, 7], З: [7, 1, 3, 1, 7],
    А: [7, 5, 7, 5, 5], Н: [5, 5, 7, 5, 5], Я: [7, 5, 7, 3, 5],
  };
  const receivingGlyphs = {
    П: lockerGlyphs.П, Р: [7, 5, 7, 4, 4], И: [5, 5, 7, 5, 5], Ё: [7, 4, 7, 4, 7],
    М: [5, 5, 5, 5, 5], К: [5, 5, 6, 5, 5], А: lockerGlyphs.А,
  };
  function receivingDisplay(sign: ReturnType<typeof receivingSign>) {
    const c = context();
    const { x, y, size, emitter } = sign;
    const mount = (emitter.y - y) / size;
    const tint = '#67eaff';
    c.save();
    // The receiving door faces the other wall, so its horizontal axis slopes down.
    c.transform(size, .5 * size, 0, size, x, y);
    // Bolt the projector to the lintel and continue both door jambs to the glass.
    const jamb = sign.jamb / size;
    c.fillStyle = '#041523';
    c.fillRect(-jamb - 5, mount - 7, 2 * jamb + 10, 10);
    for (const side of [-1, 1]) {
      c.fillStyle = '#051724';
      c.fillRect(side * jamb - 5, 17, 10, mount - 14);
      c.fillStyle = '#719eae';
      c.fillRect(side * jamb - 3, 18, 5, mount - 17);
    }
    hologram(tint, 0, mount - 3, 84);
    edgePulse(c, motion.displayTime, 84, 18, tint);
    c.fillStyle = '#b7faff';
    // All stems use the same three-column grid. Half steps shape the diagonals.
    let left = -74.25;
    for (const [letter, glyph] of Object.entries(receivingGlyphs)) {
      glyph.forEach((bits, row) => {
        for (let col = 0; col < 3; col++)
          if (bits & (4 >> col)) c.fillRect(left + col * 5.5, row * 5.2 - 12, 5.4, 5.1);
      });
      if (letter === 'И') {
        c.fillRect(left + 8.25, -6.8, 2.65, 5.1);
        c.fillRect(left + 5.5, 3.6, 2.65, 5.1);
      } else if (letter === 'М') {
        // A deep V between the full-height stems keeps М distinct from Н.
        c.beginPath();
        c.moveTo(left, -12);
        c.lineTo(left + 5.4, -12);
        c.lineTo(left + 8.2, -3);
        c.lineTo(left + 11, -12);
        c.lineTo(left + 16.4, -12);
        c.lineTo(left + 10, 4);
        c.lineTo(left + 6.4, 4);
        c.fill();
      } else if (letter === 'Ё') {
        c.fillRect(left, -18, 5.4, 4);
        c.fillRect(left + 11, -18, 5.4, 4);
      }
      left += 22;
    }
    c.restore();
  }

  const lockerSource = () => lockerPoint(.44, 1.465);
  const lockerOffset = pt(13, -45);
  function lockerDoor(g: Game) {
    const c = context();
    const a = motion.angle;

    const panel = (start: number, end: number, low: number, high: number, color: string, angle = a) => {
      c.beginPath();
      for (const q of [
        lockerPoint(start, low, angle),
        lockerPoint(end, low, angle),
        lockerPoint(end, high, angle),
        lockerPoint(start, high, angle),
      ])
        c.lineTo(q.x, q.y);
      c.closePath();
      c.fillStyle = color;
      c.fill();
    };
    const s = camera.s;
    // Interior, rail, shelf and a hanging work coat in the crack.
    panel(0, 0.889, 0.078, 2.4, '#050e18', 0);
    panel(0.4, 0.83, 0.44, 1.76, '#102632', 0);
    panel(0.59, 0.83, 1.48, 1.54, '#786145', 0);
    for (const z of [0.34, 1.93]) panel(0.02, 0.86, z, z + 0.034, '#446075', 0);
    panel(0.831, 0.872, 0.14, 2.32, standby ? '#236371' : '#53aeac', 0);
    panel(0, 0.884, 0.081, 2.39, standby ? '#123444' : '#196978');
    panel(0.02, 0.857, 0.137, 2.34, standby ? '#114354' : '#237f87');
    panel(0.854, 0.884, 0.09, 2.38, '#0e293a');
    panel(0.014, 0.874, 2.34, 2.38, '#89bfc1');
    // Rolled edges, vent banks and a recessed kick plate.
    panel(.055, .824, .22, 2.26, standby ? '#103648' : '#135663');
    panel(.077, .80, .246, 2.24, standby ? '#134356' : '#217581');
    panel(.02, .86, .085, .18, '#102232');
    for (const base of [.36, 1.94]) {
      for (let i = 0; i < 4; i++) {
        const z = base + i * .074;
        panel(.16, .72, z, z + .047, '#081d2b');
        panel(.16, .72, z - .018, z, standby ? '#40747c' : '#69bdc0');
      }
    }
    for (const z of [.29, 1.98]) {
      panel(-.02, .056, z, z + .21, '#0f2534');
      panel(-.012, .032, z + .03, z + .19, '#859ca3');
    }
    panel(0.145, 0.316, 0.93, 1.378, '#0b1927');
    const handle = (z: number) => lockerPoint(0.23, z, a, 0.063);
    line(handle(0.99), handle(1.33), '#060f1b', 12 * s);
    line(handle(0.99), handle(1.33), '#adbdba', 7 * s);
    panel(.18, .70, 1.42, 1.51, '#0b1927');
    panel(.22, .66, 1.45, 1.48, g.player.hidden ? amber : mint);
    if (a >= .7) return;
    const source = lockerSource();
    c.save();
    c.globalAlpha *= 1 - ease((a - .34) / .36);
    c.translate(source.x, source.y);
    c.transform(s, -.5 * s, 0, s, 0, 0);
    c.translate(lockerOffset.x, lockerOffset.y);
    hologram(g.player.hidden ? amber : mint, -lockerOffset.x, -lockerOffset.y);
    if (!g.player.hidden) activeEdges('locker', 54, 18);
    c.scale(1.18, 1);
    c.fillStyle = g.player.hidden ? amber : '#b7ffea';
    const word = g.player.hidden ? 'ЗАНЯТ' : 'ПУСТО';
    for (let i = 0; i < word.length; i++) {
      const glyph = lockerGlyphs[word[i] as keyof typeof lockerGlyphs];
      glyph.forEach((bits, row) => {
        for (let col = 0; col < 3; col++)
          if (bits & (4 >> col)) c.fillRect((4 * i + col - 9.5) * 4, (row - 2.5) * 5.6, 3.9, 5.5);
      });
    }
    c.restore();
  }

  const digits = [
    [7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 7, 1, 7], [5, 5, 7, 1, 1],
  ];

  const dialCenter = () => at(.43, 6, 1.86);
  const breakerCenter = () => at(7.205, .5, 2.13);
  function hitsHologram(id: 'locker' | 'radio' | 'light', p: Point) {
    const locker = id === 'locker';
    if (locker && motion.angle >= .7) return false;
    const center = locker ? lockerSource() : id === 'light' ? breakerCenter() : dialCenter();
    const dx = (p.x - center.x) / camera.s;
    const x = dx - (locker ? lockerOffset.x : 0);
    const y = (p.y - center.y) / camera.s + dx * .5 - (locker ? lockerOffset.y : 0);
    return Math.abs(x) <= 55 + 2 / camera.s && Math.abs(y) <= 21 + 3 / camera.s;
  }

  function radioDial(g: Game) {
    const c = context();
    const s = camera.s;
    const center = dialCenter();
    const remaining = Math.min(4, Math.max(0, Math.ceil(seconds(g.props.radioAt - g.time))));
    const playing = g.time - g.props.rangAt < 2.1;
    c.save();
    c.translate(center.x, center.y);
    c.transform(s, -.5 * s, 0, s, 0, 0);
    const tint = remaining || playing ? amber : mint;
    hologram(tint);
    if (!playing) activeEdges('radio', 54, 18, tint);
    c.scale(1.5, 1.55);
    c.fillStyle = remaining || playing ? '#ffdb91' : '#acffed';
    if (remaining) {
      // Ren stands in front of the right speaker while winding the timer.
      digits[remaining].forEach((bits, row) => {
        for (let col = 0; col < 3; col++)
          if (bits & (4 >> col)) c.fillRect(-29 + col * 6, -10 + row * 4, 6, 4);
      });
      for (let i = 0; i < remaining; i++) c.fillRect(-4 + i * 9, -6, 6, 12);
    } else {
      c.fillRect(-22, -8, 4, 15);
      c.fillRect(-22, -8, 10, 4);
      c.fillRect(-29, 2, 10, 7);
      for (let i = 0; i < 6; i++) {
        const height = playing ? 11 + 7 * Math.sin(g.time * 23 + i * 2) : [5, 9, 15, 11, 6, 9][i];
        c.fillRect(-6 + i * 6, 8 - height, 4, height);
      }
    }
    c.restore();
  }

  function breakerDisplay(power: boolean) {
    const c = context();
    const s = camera.s;
    const center = breakerCenter();
    const tint = power ? mint : amber;
    c.save();
    c.translate(center.x, center.y);
    c.transform(s, .5 * s, 0, s, 0, 0);
    hologram(tint, -12);
    activeEdges('light', 54, 18, tint);
    c.scale(1.5, 1.4);
    c.fillStyle = power ? '#acffed' : '#ffdb91';
    c.beginPath();
    for (const [x, y] of [[-16,-11],[-7,-11],[-14,-2],[-7,-2],[-22,12],[-17,2],[-24,2]])
      c.lineTo(x, y);
    c.fill();
    if (power) {
      for (let i = 0; i < 3; i++) c.fillRect(1 + i * 8, 2 - i * 5, 5, 6 + i * 5);
    } else c.fillRect(1, -2, 21, 5);
    c.restore();
  }

  function tuning(g: Game) {
    const c = context();
    const age = g.time - g.props.rangAt;
    const volume = age < 2.1 ? 1 : g.props.radioAt ? 0.52 : motion.cue('radio') * 0.72;
    if (volume < 0.01) return;
    const s = camera.s,
      t = g.time;
    const beat = volume * (0.5 + 0.5 * Math.sin(22 * t));
    // A flexible antenna rebounds with the speaker cone. The tuner is
    // intentionally silent until Ren actually winds the timer.
    const spring = at(0.105, 6.56 + 0.12 * beat, 2.14 + 0.08 * beat);
    line(at(0.105, 6.3, 1.48), spring, '#152130', 4 * s);
    line(at(0.105, 6.3, 1.48), spring, '#bdcfdb', 2 * s);
    glow(spring, (15 + beat * 34) * s, '#ffb942a0');
    dot(spring, (3 + beat * 3) * s, '#ffce87');
    for (const y of [5.77, 6.23]) {
      const q = at(0.446 + beat * 0.052, y, 1.2);
      c.save();
      c.translate(q.x, q.y);
      c.transform(s, -0.5 * s, 0, 1.22 * s, 0, 0);
      dot(pt(0, 0), 12.8 + beat * 4.65, '#08101b');
      dot(pt(0, 0), 10 + beat * 3.8, standby ? '#2a445a' : '#506474');
      dot(pt(0, 0), 6 + beat * 2, '#192535');
      dot(pt(0, -1), 3 + beat * 1.6, '#a8b7b9');
      c.restore();
      if (beat > 0.12) {
        c.save();
        c.globalAlpha = beat;
        for (const side of [-1, 1]) {
          const v = side * (0.18 + beat * 0.06);
          line(at(0.46, y + v, 1.13), at(0.46 + beat * 0.045, y + v, 1.265), '#f4cc87', Math.max(1.1, 3 * s));
        }
        c.restore();
      }
    }
  }

  function handleCase(p: Point, z: number, size: number, lift: number) {
    const c = context();
    const swivel = 0.12 + lift * 1.43;
    const s = camera.s * size;
    const grip = (side: number, height: number) =>
      at(
        p.x + 0.16 * side * size,
        p.y + 0.202 * size * height * Math.cos(swivel),
        z + size * (0.517 + 0.202 * height * Math.sin(swivel)),
      );
    c.save();
    c.lineCap = 'round';
    for (const side of [-1, 1]) {
      line(grip(side, 0), grip(side, 1), '#131c24', 7 * s);
      line(grip(side, 0), grip(side, 1), '#adbdc5', 3 * s);
    }
    line(grip(-1, 1), grip(1, 1), '#0e1a26', 10 * s);
    line(grip(-0.87, 1), grip(0.87, 1), '#384352', 5 * s);
    c.restore();
  }

  // The left display shares the protected supply with the sensors.
  // Paint onto the two glass faces before the cutaway and actors.
  function dispatch(g: Game, backup: boolean) {
    const c = context();
    const s = camera.s;
    const age = g.events.effect?.item === 'computer' ? g.time - g.events.effect.t : Infinity;
    const countdown = g.security.diagnosticSeconds;
    const reading = !!countdown || (age > 0.13 && (age < 1.2 || g.security.readingDispatch));
    const armed = g.security.sensorsArmed || g.security.alarm;
    if (!countdown) {
      const key = at(4.52, .23, 1.19);
      c.save();
      c.transform(s, .5 * s, 0, s, key.x, key.y);
      activeEdges('computer', 30, 10);
      c.restore();
    }
    for (const x of [4.52, 5.39]) {
      const left = x < 5;
      if (!backup && !(reading && left)) {
        const z = 1.58 - 0.304 * ((motion.rotor * 0.38 + x) % 1);
        line(at(x - 0.347, 0.228, z), at(x + 0.34, 0.228, z), '#8cffff68', 2.8 * s);
        if (Math.sin(motion.rotor * 6 + x) > 0) dot(at(x + 0.23, 0.23, 1.595), 3 * s, mint);
        continue;
      }
      const center = at(x, 0.222, 1.465);
      c.save();
      c.translate(center.x, center.y);
      c.transform(s, s * 0.5, 0, s, 0, 0);
      c.fillStyle = left ? '#0a202b' : '#040d18';
      c.fillRect(-36, -32, 72, 64);
      if (left) {
        c.fillStyle = '#d4fff8';
        c.font = 'bold 22px monospace';
        c.textAlign = 'center';
        c.fillText('K-17', 0, -7);
        c.fillStyle = armed ? '#ff5042' : mint;
        if (countdown) {
          c.fillStyle = countdown <= 3 ? amber : mint;
          c.font = 'bold 32px monospace';
          c.fillText('0' + countdown, 0, 25);
        } else if (armed) {
          for (const y of [0, 10, 20]) c.fillRect(-29, y, 58, 5);
        } else {
          c.fillRect(-29, 10, 19, 5);
          c.fillRect(10, 10, 19, 5);
        }
        if (reading && age > 0.13 && age < 0.58) {
          c.fillStyle = '#bffffb99';
          c.fillRect(-36, -32 + 60 * ease((age - 0.13) / 0.45), 72, 4);
        }
      }
      c.restore();
      if (left) glow(at(x, 0.23, 1.37), 65 * s, armed ? '#ff402646' : '#5affdd40');
    }
  }

  function airAndPower(g: Game) {
    const c = context();
    standby = !g.props.power;
    const t = motion.rotor + g.lift.rideTime + (g.lift.departing ? 2 * g.lift.rideRemaining : 0),
      s = camera.s;
    extractor('hall', t, standby);
    for (const mirror of [false, true]) {
      const roof = (x: number, y: number, z: number) => (mirror ? at(y, x, z) : at(x, y, z));
      for (const x of [-2.55, -0.84]) {
        const hub = roof(x, -4.66, 3.49);
        c.save();
        c.translate(hub.x, hub.y);
        c.scale(s, s * 0.5);
        c.rotate((mirror ? -1 : 1) * t * (2.1 - 0.22 * x));
        c.fillStyle = standby ? '#172739' : '#284963';
        for (let i = 0; i < 8; i++) {
          c.rotate(Math.PI / 4);
          c.beginPath();
          c.moveTo(15, 0);
          c.lineTo(58, -18);
          c.lineTo(73, 5);
          c.lineTo(20, 8);
          c.fill();
        }
        c.restore();
        dot(hub, 7 * s, standby ? '#263346' : '#5b8399');
      }
      const beacon = roof(-3.52, -3.99, 4.39);
      if (Math.cos(t * 2.35) > 0.77) {
        glow(beacon, 58 * s, '#ff43208c');
        dot(beacon, 6 * s, '#ff8664');
      }
    }
    // Two short survey ribbons. Under the pallet they stream towards the
    // open end. At the rail a loose tie is disturbed by the vault.
    for (const tunnel of [true, false]) {
      const q = motion.cue(tunnel ? 'tunnel' : 'rail');
      const passing =
        g.passages.transit?.id === (tunnel ? 'tunnel' : 'rail') ? Math.sin(Math.PI * g.passages.progress) : 0;
      const wave = Math.sin(t * 4.9 + (tunnel ? 1 : 0));
      const dx = 0.06 * wave + q * (0.15 + 0.09 * wave) + passing * 0.24;
      const knot = (f: number) =>
        tunnel
          ? at(
              fixed.tunnel.x - 0.29 + 0.048 * Math.sin(t * 5 + 4 * f) * f,
              fixed.tunnel.y + 0.616 + dx * f,
              1.1 - 0.364 * f + dx * f * 0.21,
            )
          : at(3.5 + dx * f, 1.44 + 0.025 * f, 1.085 - 0.32 * f + 0.19 * dx * f);
      const color = standby ? '#974334' : '#de4826';
      line(knot(0), knot(0.5), color, 8 * s);
      line(knot(0.5), knot(1), color, 9 * s);
      line(knot(0.72), knot(0.85), standby ? '#b8a78c' : '#ffdf95', 9 * s);
    }
  }

  function latch(g: Game) {
    if (g.vault.open) return;
    const slide = motion.cue('door');
    const s = camera.s;
    for (const side of [-1, 1]) {
      const x = 2 + side * (0.42 + 0.117 * (1 - slide));
      line(at(x - 0.127, 2.707, 1.29), at(x + 0.127, 2.707, 1.29), '#0a1a2a', 11 * s);
      line(at(x - 0.115, 2.707, 1.29), at(x + 0.115, 2.707, 1.29), '#91a7af', 6 * s);
      line(at(x, 2.707, 1.227), at(x, 2.707, 1.353), '#152935', 6 * s);
    }
    if (slide) glow(at(2, 2.69, 2.2), slide * 72 * s, '#ffb74dbb');
  }

  function cartTracks(g: Game) {
    const c = context();
    const nudge = motion.cue('cart');
    if (!nudge || g.props.cartMoved) return;
    const s = camera.s;
    c.save();
    for (const side of [-1, 1]) {
      if (!g.props.canRoll(side)) continue;
      for (const y of [4.68, 5.32]) {
        for (let j = 0; j < 4; j++) {
          const x = g.props.cart.x + side * (0.69 + j * 0.227);
          c.globalAlpha = nudge * (0.55 + 0.45 * Math.sin(g.time * 10 - j * 1.6));
          line(at(x - 0.07, y, 0.062), at(x + 0.07, y, 0.062), '#8dfae6', Math.max(1.7, 6 * s));
        }
      }
    }
    c.restore();
  }
  // Mechanical parts are projected in room coordinates so camera zoom and pan
  // keep the handles, hinges and indicators attached to the baked scenery.
  function breakerGrip(lever: number) {
    const s = camera.s;
    const handle = at(7.11, .53 + .06 * Math.sin(Math.PI * lever), 1.42 - .54 * lever);
    return {
      handle,
      tip: pt(handle.x + 17 * s, handle.y + 8.5 * s),
      base: pt(handle.x - 17 * s, handle.y - 8.5 * s),
    };
  }
  function mechanisms(g: Game, lever: number) {
    const c = context();
    const s = camera.s,
      e = g.events.effect,
      age = e ? g.time - e.t : 10;
    c.save();
    c.lineCap = 'round';
    const pivot = at(7.11, .46, 1.15);
    const { handle, tip, base } = breakerGrip(lever);
    line(pivot, handle, '#0c1826', 17 * s);
    line(pivot, handle, '#a8b5bd', 8 * s);
    line(tip, base, '#3b2112', 19 * s);
    line(tip, base, '#ffb239', 12 * s);
    if (g.props.power && motion.rattle > 0.16) {
      const charge = (motion.rattle - 0.16) / 0.14;
      const fuse = at(6.83, 0.56, 1.46);
      glow(fuse, charge * 78 * s, '#7dfdffba');
      for (let i = 0; i < 3; i++) {
        const end = at(
          6.83 + 0.18 * Math.cos(g.time * 23 + i * 2),
          0.59,
          1.5 + charge * 0.26 * Math.sin(2 * i + 1),
        );
        line(fuse, end, '#fff8cc', 2.4 * s);
      }
    }
    if (e?.item === 'light' && age > 0.21 && age < 0.55) {
      const t = (age - 0.21) / 0.34;
      glow(handle, 110 * s * (1 - t), '#96eeffcc');
      for (let i = 0; i < 11; i++) {
        const u = i * 2.4;
        const spark = (f: number) =>
          pt(handle.x + s * f * Math.cos(u) * 110, handle.y + s * (f * Math.sin(u) * 63 + 85 * f * f));
        line(spark(t), spark(t * 0.81), i % 2 ? '#aaf4ff' : '#ffce87', 2 * s);
      }
    }
    lockerDoor(g);
    tuning(g);
    const music = g.time - g.props.rangAt;
    if (g.props.radioAt || music < 2.1) {
      const k = music < 2.1 ? music * 3 : g.time * 1.6;
      const lamp = screen(pt(0.4, 6), 1.39);
      glow(lamp, (36 + 23 * Math.sin(k * 6)) * s, '#ffca7640');
      for (const y of [5.77, 6.23]) {
        const q = screen(pt(0.41, y), 1.2);
        c.save();
        c.translate(q.x, q.y);
        c.transform(1, -0.5, 0, 1, 0, 0);
        for (let j = 0; j < 2; j++) {
          const f = (k + 0.5 * j) % 1;
          c.globalAlpha = 1 - f;
          c.beginPath();
          c.arc(0, 0, (12 + f * (music < 2.1 ? 60 : 18)) * s, 0, Math.PI * 2);
          c.strokeStyle = amber;
          c.lineWidth = 4 * s;
          c.stroke();
        }
        c.restore();
      }
    }
    radioDial(g);
    if (g.cargo.carried || (e?.item === 'lift' && age < 1.6)) {
      for (const [x, y] of [
        [5.61, 8.44],
        [8.44, 5.61],
      ]) {
        const theta = g.lift.animationTime * 7.5;
        const center = at(x, y, 1.726 + g.lift.platformHeight);
        const ray = at(x + 0.23 * Math.cos(theta), y + 0.23 * Math.sin(theta), 1.726 + g.lift.platformHeight);
        line(center, ray, '#ffb04165', 10 * s);
        glow(ray, 42 * s, '#ffb433a8');
      }
    }
    if (e?.item === 'lift' && age < 1.6) {
      for (let i = 0; i < 3; i++) {
        const pulse = ease((age - i * 0.18) / 0.9);
        c.globalAlpha = 1 - pulse;
        ring(screen(fixed.lift, g.lift.platformHeight + 0.1 + pulse * 0.5), s * (50 + pulse * 110), amber, 2.4);
      }
    }
    c.restore();
  }

  return { receivingDisplay, motion, extractor, breakerGrip, breakerDisplay, wallTarget, hitsHologram, activeEdges, mechanisms, airAndPower, lockerPoint, latch, cartTracks, handleCase, dispatch };
}


export function drawExtractor(c: CanvasRenderingContext2D, center: Point, s: number, time: number, standby: boolean, diagonal = false) {
  function dot(p: Point, r: number, color: string) {
    c.beginPath();
    c.arc(p.x, p.y, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  const angle = time * fan.speed;
  c.save();
  c.translate(center.x, center.y);
  c.transform(96 * s * (diagonal ? Math.SQRT2 : 1), diagonal ? 0 : -48 * s, 0, heightUnit * s, 0, 0);
  c.beginPath();
  c.arc(0, 0, 0.922, 0, Math.PI * 2);
  c.clip();
  // The cavity hides the baked grille behind the rotating impeller.
  const cavity = c.createRadialGradient(0, 0, 0.1, 0, 0, 0.92);
  cavity.addColorStop(0, '#1b2431');
  cavity.addColorStop(1, '#080e18');
  c.fillStyle = cavity;
  c.fillRect(-1, -1, 2, 2);
  const face = c.createLinearGradient(0, -0.26, 0, 0.22);
  face.addColorStop(0, standby ? '#162133' : '#282e3a');
  face.addColorStop(0.45, standby ? '#36445c' : '#677182');
  face.addColorStop(0.58, standby ? '#273243' : '#3e485f');
  face.addColorStop(1, standby ? '#142738' : '#1f3848');
  c.save();
  c.rotate(angle);
  for (let i = 0; i < fan.blades; i++) {
    c.rotate((2 * Math.PI) / fan.blades);
    c.beginPath();
    c.moveTo(0.12, -0.07);
    c.bezierCurveTo(0.48, -0.41, 0.84, -0.23, 0.86, -0.11);
    c.lineTo(0.83, 0.19);
    c.quadraticCurveTo(0.48, 0.05, 0.12, 0.08);
    c.globalAlpha = 0.77 + 0.19 * Math.sin(angle + (i * 2 * Math.PI) / fan.blades);
    c.fillStyle = face;
    c.fill();
    c.strokeStyle = standby ? '#445065' : '#91a0b27a';
    c.lineWidth = 0.016;
    c.stroke();
  }
  c.restore();
  for (const r of [0.43, 0.68]) {
    c.beginPath();
    c.arc(0, 0, r, 0, 2 * Math.PI);
    c.strokeStyle = '#101926';
    c.lineWidth = 0.051;
    c.stroke();
    c.strokeStyle = '#64778c';
    c.lineWidth = 0.012;
    c.stroke();
  }
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 4);
    c.beginPath();
    c.moveTo(-1, 0);
    c.lineTo(1, 0);
    c.strokeStyle = '#0c1826';
    c.lineWidth = .042;
    c.stroke();
  }
  dot(pt(0, 0), 0.21, '#101524');
  dot(pt(0, -0.02), 0.153, standby ? '#303b54' : '#8192a1');
  dot(pt(0, 0), 0.09, '#29394b');
  c.restore();
}
