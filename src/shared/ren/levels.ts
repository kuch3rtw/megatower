type Context = CanvasRenderingContext2D;
type Paint = () => void;

function ease(x:number) {
  const t = Math.max(0,Math.min(1,x));
  return t*t*(3-2*t);
}

export const rearOpacity = (t:number) => ease(t*3);
export const ladderOpacity = (t:number) => ease((t-.26)/.13);

// A whole deck is one layer. Never fade its furniture, doors and shadows
// independently. The lower actor and the clipped upper one share a pose.
export function paintLevels(t:number, layer:(alpha:number,paint:Paint)=>void,
  lower:Paint, upper:()=>Context, aboveLip:Paint) {
  if (t>=1) return lower();
  if (rearOpacity(t)<1) layer(rearOpacity(t),lower);
  else lower();
  layer(1-ease((t-.345)/.25),()=>{
    const c = upper();
    c.save();
    c.resetTransform();
    c.globalCompositeOperation = 'source-atop';
    c.globalAlpha = .93*ease((t-.25)/.21);
    c.fillStyle = '#03101e';
    c.fillRect(0,0,c.canvas.width,c.canvas.height);
    c.restore();
    aboveLip();
  });
}

export function clipHatch(c:Context,x:number,y:number,halfWidth:number,height:number) {
  c.beginPath();
  c.moveTo(x-halfWidth,y-height);
  c.lineTo(x+halfWidth,y-height);
  c.lineTo(x+halfWidth,y);
  c.lineTo(x,y+halfWidth/2);
  c.lineTo(x-halfWidth,y);
  c.clip();
}
