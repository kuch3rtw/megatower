export function paintSkyline(city: HTMLCanvasElement, w: number, h: number, dpi: number) {
  // Bake the skyline at display density once per resize. Light bleeds through
  // the rain between roofs. Keep the brightest lights below the playing floor.
  city.width = Math.ceil(w * dpi);
  city.height = Math.ceil(h * dpi);
  const bg = city.getContext('2d')!;
  bg.scale(dpi, dpi);
  let seed = 127;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const haze = (cx: number, cy: number, r: number, color: string) => {
    const light = bg.createRadialGradient(cx, cy, 0, cx, cy, r);
    light.addColorStop(0, color);
    light.addColorStop(1, color.slice(0, 7) + '00');
    bg.fillStyle = light;
    bg.fillRect(cx - r, cy - r, r * 2, r * 2);
  };
  haze(w * 0.51, h * 0.39, h * 0.58, '#296189ad');
  for (let i = 0; i < 3; i++) {
    const step = 5 + i * 2;
    for (let x = -30; x < w; ) {
      const size = step * (4 + Math.floor(rnd() * 8));
      const y = h * (0.025 + i * 0.29 + rnd() * 0.27);
      const tint = rnd() < 0.42 ? '#ffc68b' : '#71d4fc';
      const body = bg.createLinearGradient(x, y, x + size * 0.7, y + h * 0.29);
      body.addColorStop(0, ['#19384e', '#0f283f', '#091c2c'][i]);
      body.addColorStop(1, '#040f1c');
      bg.fillStyle = body;
      bg.fillRect(x, y, size, h - y);
      bg.fillRect(x + step, y - step * 0.79, size * 0.32, step);
      bg.fillRect(x + size * 0.56, y - step * 0.47, size * 0.34, step);
      if (rnd() < 0.6) {
        const antenna = step * (2 + 3 * rnd());
        bg.fillRect(x + step * 1.52, y - antenna, 0.95, antenna);
        bg.fillStyle = '#ff9979b5';
        bg.fillRect(x + step * 1.52, y - antenna, 1.3, 1.8);
        haze(x + step * 1.52, y - antenna, 8, '#fc5c425e');
      }
      bg.fillStyle = '#030d1b75';
      bg.fillRect(x + size * 0.72, y, size * 0.28, h - y);
      for (let k = y + step; k < h; k += step) {
        if (rnd() < 0.34) continue;
        const lit = rnd() < 0.13;
        for (let j = x + step * 0.5; j < x + size - step * 0.6; j += step) {
          if (!lit && rnd() < 0.5) continue;
          bg.fillStyle = tint + (lit ? '68' : rnd() < 0.3 ? '41' : '1c');
          bg.fillRect(j, k, step * 0.54, step * 0.24);
        }
      }
      if (i && rnd() < 0.5) {
        const hue = rnd() < 0.5 ? '#ff602b' : '#26e9ed';
        bg.fillStyle = hue + '70';
        bg.fillRect(x + size * 0.75, y + 6, 1.7, size * 0.64);
        haze(x + size * 0.75, y + size * 0.31, 40, hue + '55');
      }
      x += size + 1 + rnd() * 3;
    }
    haze(w * (i === 1 ? 0.95 : 0.04), h * (0.37 + i * 0.22), h * 0.29, i === 1 ? '#e57c4845' : '#358ec248');
  }
  const fade = bg.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, '#06101a4a');
  fade.addColorStop(0.21, '#06101a00');
  fade.addColorStop(0.73, '#06101a00');
  fade.addColorStop(1, '#06101a40');
  bg.fillStyle = fade;
  bg.fillRect(0, 0, w, h);
}
