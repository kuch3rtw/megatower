// A distant elevated line. Its bridge is baked into the skyline on resize.
// Only the cars move, on the same parallax plane as the city.
function track(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.translate(0, h * 0.78);
  ctx.transform(1, -0.13, 0, 1, 0, Math.min(w, h) * 0.065);
}
export function bridge(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  track(ctx, w, h);
  ctx.fillStyle = '#061521';
  ctx.fillRect(0, 0, w, 14);
  ctx.fillStyle = '#1f4051';
  ctx.fillRect(0, 0, w, 1.5);
  ctx.fillStyle = '#133347';
  ctx.fillRect(0, 10, w, 2);
  for (let x = 28; x < w + 25; x += 103) {
    ctx.fillStyle = '#06141f';
    ctx.fillRect(x, 13, 9, h);
    ctx.fillRect(x - 9, 13, 27, 5);
    ctx.fillStyle = '#112633';
    ctx.fillRect(x + 7, 15, 2, h);
    ctx.fillStyle = '#a25d40';
    ctx.fillRect(x - 2, 5, 11, 1.5);
    ctx.fillStyle = '#132838';
    ctx.fillRect(x, -32, 1, 32);
    ctx.fillRect(x - 6, -30, 13, 1);
  }
  ctx.restore();
}
export function passingTrain(ctx: CanvasRenderingContext2D, w: number, h: number, time: number) {
  const front = ((time * 0.102) % (w + 1210)) - 16;
  if (front > w + 408) return;
  ctx.save();
  track(ctx, w, h);
  ctx.translate(front, 0);
  ctx.fillStyle = '#29587185';
  ctx.fillRect(-front, -28, w, 1);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = '#17364a';
    ctx.beginPath();
    ctx.roundRect(-78, -18, 77, 17, [4, i ? 3 : 12, 2, 2]);
    ctx.fill();
    ctx.fillStyle = '#2c5062';
    ctx.fillRect(-74, -18, 64, 1.2);
    ctx.fillStyle = '#081c2e';
    ctx.fillRect(-77, -15, 70, 8);
    ctx.fillStyle = '#844b3b';
    ctx.fillRect(-77, -5, 75, 1.5);
    for (let j = 0; j < 8; j++) {
      ctx.fillStyle = ['#a37b58', '#504c44', '#81a5af', '#ac8558'][(i * 3 + j) % 4];
      ctx.fillRect(-74 + 8 * j, -14, 5, 5);
    }
    if (!i) {
      const beam = ctx.createRadialGradient(-3, -6, 0, -3, -6, 25);
      beam.addColorStop(0, '#ffd3a4b0');
      beam.addColorStop(1, '#ffb98100');
      ctx.fillStyle = beam;
      ctx.fillRect(-28, -31, 50, 50);
      ctx.fillStyle = '#ffddb7';
      ctx.fillRect(-6, -8, 5, 2);
    }
    ctx.translate(-80, 0);
  }
  ctx.restore();
}
