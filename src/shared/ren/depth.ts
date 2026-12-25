// Nearest sampling preserves the front surface on both sides of a sharp edge.
// Width and height must be in the same projection as the character renderer.
export function readDepthPass(image:HTMLImageElement,u=0,v=0,scale=1) {
  const tmp = document.createElement('canvas');
  const width = tmp.width = Math.round(image.width*scale);
  const height = tmp.height = Math.round(image.height*scale);
  const d = tmp.getContext('2d',{willReadFrequently:true})!;
  d.imageSmoothingEnabled = false;
  d.drawImage(image,0,0,width,height);
  const bytes = d.getImageData(0,0,width,height).data;
  const pixels = new Uint8ClampedArray(width*height);
  for (let i=0;i<pixels.length;i++) pixels[i] = bytes[4*i];
  tmp.width = 0;
  return {u,v,width,height,pixels};
}

// Half-size mask for contacts on the floor, in the stage's 192 px projection.
export function floorMaskFromDepth(target:HTMLCanvasElement,mask:Uint8ClampedArray,
  roomWidth:number,roomHeight:number,center:{v:number;depth:number}) {
  const w = target.width = roomWidth / 2, h = target.height = roomHeight / 2;
  const ctx = target.getContext('2d')!,
    pixels = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = Math.floor(i / w) * 2,
      u = (i % w) * 2;
    const dz = center.depth - (32 + mask[v * roomWidth + u] / 16);
    const height = dz * 0.5 - (Math.sqrt(3 / 8) * (v - center.v)) / 96;
    if (Math.abs(height) < 0.145) pixels.data[4 * i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return ctx;
}
