type Point = { x:number; y:number };
type Canvas = CanvasRenderingContext2D;
export const walkColor = '#7ff5dc';
export const destinationRadius = 52;

// A selected object has its own anchor, independent of the last walkable tile.
export function interactionRing(c:Canvas, anchor:Point, color:string, radius=13) {
  c.beginPath();
  c.arc(anchor.x, anchor.y, radius, 0, Math.PI * 2);
  c.lineWidth = 5;
  c.strokeStyle = '#061521';
  c.stroke();
  c.lineWidth = 2;
  c.strokeStyle = color;
  c.setLineDash([radius*14/13, radius*6.42/13]);
  c.stroke();
  c.setLineDash([]);
}

export function floorRing(c:Canvas, p:Point, radius:number, color:string, width=1.6) {
  c.beginPath();
  c.ellipse(p.x,p.y,radius,radius/2,0,0,2*Math.PI);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

// All route coordinates and dash lengths are in CSS pixels. Only the
// destination footprint changes size with the room camera.
export function walkTrace(c:Canvas, start:Point, steps:readonly Point[], screen:(cell:Point)=>Point,
  colorAt?:(cell:Point)=>string) {
  if (!steps.length) return;
  c.save();
  let end = start;
  c.setLineDash([3,5]);
  for (const cell of steps) {
    const next = screen(cell);
    c.beginPath();
    c.moveTo(end.x,end.y);
    c.lineTo(next.x,next.y);
    c.strokeStyle = colorAt?.(cell) ?? walkColor;
    c.lineWidth = 2.4;
    c.stroke();
    end = next;
  }
  c.restore();
  return end;
}

export function previewTrace(c:Canvas, start:Point, steps:readonly Point[], screen:(cell:Point)=>Point) {
  c.save();
  c.lineJoin = c.lineCap = 'round';
  let end = start;
  c.beginPath();
  c.moveTo(start.x,start.y);
  for (const cell of steps) {
    end = screen(cell);
    c.lineTo(end.x,end.y);
  }
  c.strokeStyle = '#061521d9';
  c.lineWidth = 5;
  c.stroke();
  c.strokeStyle = walkColor;
  c.lineWidth = 2.5;
  c.setLineDash([6,4]);
  c.stroke();
  c.restore();
  return end;
}

export function previewTarget(c:Canvas,end:Point, reachable = true) {
  c.save();
  floorRing(c,end,11,'#061521',5);
  floorRing(c,end,11,reachable ? walkColor : '#ffca76',2);
  c.beginPath();
  if (reachable) {
    c.fillStyle = walkColor;
    c.arc(end.x,end.y,3,0,2*Math.PI);
    c.fill();
  } else {
    c.moveTo(end.x-3,end.y-3);
    c.lineTo(end.x+3,end.y+3);
    c.moveTo(end.x-3,end.y+3);
    c.lineTo(end.x+3,end.y-3);
    c.stroke();
  }
  c.restore();
}

// Draw in the mission's 192 px tile projection. Each room applies its own
// floor depth mask to the resulting shadow and ring before painting Ren.
export function groundContact(c:Canvas, scale:number, color=walkColor) {
  c.clearRect(0,0,c.canvas.width,c.canvas.height);
  c.save();
  c.translate(c.canvas.width/2,c.canvas.height/2);
  c.scale(c.canvas.width/180,c.canvas.height/90);
  c.save();
  c.scale(1,.5);
  const shadow = c.createRadialGradient(0,0,0,0,0,87);
  shadow.addColorStop(0,'#030912d6');
  shadow.addColorStop(1,'#03091200');
  c.fillStyle = shadow;
  c.fillRect(-87,-87,174,174);
  c.restore();
  floorRing(c,{x:0,y:0},53,color,1.35/scale);
  c.restore();
}
