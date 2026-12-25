type Point = { x: number; y: number };

export function renCommand(moving: boolean) {
  return moving ? 'stop' : 'menu';
}
export type RenCommand = ReturnType<typeof renCommand>;

// Keep the rendered alpha after the room's depth test. The next actor reuses
// the same WebGL surface, so copy now and read pixels only on pointerdown.
export function createSilhouette() {
  const size = 160;
  const mask = document.createElement('canvas');
  mask.width = mask.height = size;
  const brush = mask.getContext('2d')!;
  let left = 0, top = 0, width = 0;
  function cover(frame: CanvasImageSource, x:number, y:number, w:number, h:number, alpha:number) {
    if (!width || x+w<=left || y+h<=top || x>=left+width || y>=top+width) return;
    brush.globalCompositeOperation = 'destination-out';
    brush.globalAlpha = alpha;
    const k = size/width;
    brush.drawImage(frame,(x-left)*k,(y-top)*k,w*k,h*k);
    brush.globalAlpha = 1;
  }
  function paint(frame: CanvasImageSource, x: number, y: number, side: number) {
    left = x;
    top = y;
    width = side;
    brush.globalCompositeOperation = 'copy';
    brush.drawImage(frame,0,0,size,size);
  }
  function hit(p: Point) {
    if (!width) return false;
    const x = Math.floor((p.x-left)*size/width), y = Math.floor((p.y-top)*size/width);
    return x >= 0 && x < size && y >= 0 && y < size && brush.getImageData(x,y,1,1).data[3] >= 100;
  }
  function anchor(quiet:boolean) {
    return { x:left+width/2, y:top+width*(quiet ? .54 : .44), scale:width/384 };
  }
  return { paint, cover, hit, anchor, clear() { width = 0; } };
}
