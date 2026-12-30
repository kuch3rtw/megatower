type Point = { x:number; y:number };
export type SightCell = { index:number; p:Point; high:boolean };

// Sample the live line of sight at stopping points. Overlapping observers
// contribute one tile, with active pursuit taking priority.
export function sightCells<T>(tiles:readonly Point[], guards:readonly T[],
  open:(p:Point)=>boolean, sees:(guard:T,p:Point)=>boolean, alert:(guard:T)=>boolean) {
  const result:SightCell[] = [];
  if (!guards.length) return result;
  for (const [index,p] of tiles.entries()) {
    if (!open(p)) continue;
    let visible = false, high = false;
    for (const guard of guards) {
      if (!sees(guard,p)) continue;
      visible = true;
      if (alert(guard)) {
        high = true;
        break;
      }
    }
    if (visible) result.push({index,p,high});
  }
  return result;
}

// One cache per floor. Project into the native 192px cell raster, then
// clip at half resolution with the same depth mask used for foot contacts.
export function createSightOverlay(floorMask:HTMLCanvasElement,
  world:(p:Point)=>{u:number;v:number}) {
  const canvas = document.createElement('canvas');
  const layer = canvas.getContext('2d')!;
  let previous = '';
  return (cells:readonly SightCell[]) => {
    if (!cells.length) return;
    const key = cells.map(({index,high}) => high ? -index-1 : index).join(',');
    if (key !== previous || canvas.width !== floorMask.width || canvas.height !== floorMask.height) {
      previous = key;
      if (canvas.width !== floorMask.width) canvas.width = floorMask.width;
      if (canvas.height !== floorMask.height) canvas.height = floorMask.height;
      layer.clearRect(0, 0, canvas.width, canvas.height);
      layer.save();
      layer.scale(.5, .5);
      layer.lineJoin = 'round';
      for (const { p, high } of cells) {
        const { u, v } = world(p);
        layer.beginPath();
        layer.moveTo(u, v - 43);
        layer.lineTo(u + 86, v);
        layer.lineTo(u, v + 43);
        layer.lineTo(u - 86, v);
        layer.closePath();
        layer.fillStyle = high ? '#ff302f99' : '#ff862374';
        layer.fill();
        layer.strokeStyle = high ? '#ff665b' : '#ffad56e6';
        layer.lineWidth = 6;
        layer.stroke();
      }
      layer.restore();
      layer.globalCompositeOperation = 'destination-in';
      layer.drawImage(floorMask, 0, 0);
      layer.globalCompositeOperation = 'source-over';
    }
    return canvas;
  };
}
