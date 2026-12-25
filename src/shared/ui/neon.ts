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

export function mountDisplay(c: CanvasRenderingContext2D, jamb:number, mount:number) {
  // Bolt the projector to the lintel and continue both door jambs to the glass.
  c.fillStyle = '#041523';
  c.fillRect(-jamb - 5, mount - 7, 2 * jamb + 10, 10);
  for (const side of [-1, 1]) {
    c.fillStyle = '#051724';
    c.fillRect(side * jamb - 5, 17, 10, mount - 14);
    c.fillStyle = '#719eae';
    c.fillRect(side * jamb - 3, 18, 5, mount - 17);
  }
}

export function glassPanel(c:CanvasRenderingContext2D, tint:string, emitterX:number, emitterY:number,
  half:number, shine:()=>void) {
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
  shine();
  c.fillStyle = '#04252cd9';
  c.fillRect(-half, -20, half * 2, 40);
  c.strokeStyle = tint + 'bd';
  c.lineWidth = 2;
  c.strokeRect(-half, -20, half * 2, 40);
  c.fillStyle = tint + '22';
  for (let y = -16; y < 20; y += 6) c.fillRect(1 - half, y, 2 * half - 2, 1.5);
}
