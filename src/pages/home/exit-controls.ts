import { edgePulse, glassPanel, mountDisplay } from '../../shared/ui/neon';
import { heightUnit, project } from '../lab/camera';
import entry from '../../../art/komachi-room/entrance/entry.json';
import { rooms, type Exit } from './route';
import { landing, platform } from './transfer';

export const sideDoor = (index: number, exit: Exit) => Math.max(index, exit.to) <= 2;

export function marker(index: number, exit: Exit) {
  const area = rooms[index];
  if (exit.duct) return project(area, exit.x + .5, exit.y + .5);
  return sideDoor(index, exit)
    ? project(area, exit.to < index ? 0 : area.columns, exit.y + 1)
    : project(area, exit.x + 1, index === 2 ? area.rows : 0);
}

// Coordinates in room pixels, like the lintel itself. The minimum size keeps
// the destination readable on a phone without changing the camera.
function display([u,v]:number[], slope:number, label:string, scale:number) {
  const size=Math.max(1.48,.37/scale);
  const half=Math.max(58,label.length*11+11);
  return {x:u,y:v-35*size,slope,label,size,half};
}
type Display = ReturnType<typeof display>;

export function exitSign(index:number,exit:Exit,scale:number) {
  const [u,v]=marker(index,exit);
  const side=sideDoor(index,exit);
  const label=rooms[exit.to]?.title ?? 'Лифт';
  const height=side ? (index===0 ? 2.36 : 2.85) : exit.to===4 ? 3 : entry.height;
  const sign=display([u,v-height*heightUnit],side ? -.5 : .5,label.toUpperCase(),scale);
  if (index===2 && exit.to===3) {
    // Align the glass with the top rail at the outer jamb, away from
    // the kitchen doorway and the guests standing behind the entrance.
    sign.x-=entry.span*entry.tilePx[0]*3/16;
    sign.y=v-entry.height*heightUnit+(sign.x-u)*sign.slope;
  }
  if (index===1 && exit.to===0) {
    // At small scales the jamb is flush with the left screen edge.
    const inset=Math.max(0,(sign.half+9)*sign.size-(u-60));
    sign.x+=inset;
    sign.y+=inset*sign.slope;
  }
  return sign;
}

export function deckSigns(scale:number) {
  return [
    display(project(landing,landing.lift.x+landing.lift.span/2,0,3),.5,'ЛИФТ',scale),
    display(project(landing,platform.x+platform.span,platform.y+platform.span/2,1.05),-.5,'СКЛАД',scale),
  ];
}

export function paintSign(c:CanvasRenderingContext2D,sign:Display,time:number) {
  const {x,y,slope,size,half,label}=sign;
  const tint='#67eaff';
  c.save();
  c.transform(size,size*slope,0,size,x,y);
  mountDisplay(c,Math.min(half-10,76),35);
  glassPanel(c,tint,0,32,half,()=>{
    const halo=c.createRadialGradient(0,8,0,0,8,half);
    halo.addColorStop(0,tint+'55');
    halo.addColorStop(1,tint+'00');
    c.fillStyle=halo;
    c.fillRect(-half,8-half,2*half,2*half);
  });
  edgePulse(c,time,half,18,tint);
  c.fillStyle='#b7faff';
  c.font='900 30px system-ui';
  c.textAlign='center';
  c.textBaseline='middle';
  c.fillText(label,0,-1,2*half-14);
  c.restore();
}

export type View = {left:number;top:number;scale:number};
// Native focus and pointer targets follow the projected glass. The visible
// artwork belongs to the room and travels with it during crossings.
export function positionSign(button:HTMLElement,sign:Display,{left,top,scale}:View) {
  const {x,y,slope,half,size}=sign;
  button.className='exit-sign';
  button.style.left=left+x*scale+'px';
  button.style.top=top+y*scale+'px';
  button.style.width=2*half*size*scale+'px';
  button.style.height=Math.max(30,40*size*scale)+'px';
  button.style.transform='translate(-50%,-50%) skewY('+Math.atan(slope)+'rad)';
}

export function createExitControls(nav:HTMLElement,choose:(exit:Exit)=>void) {
  let index=0;
  function show(room:number) {
    index=room;
    nav.hidden=false;
    nav.replaceChildren();
    for(const exit of rooms[index].exits) {
      const button=document.createElement('button');
      button.setAttribute('aria-label',exit.label);
      button.onclick=()=>choose(exit);
      nav.append(button);
    }
  }
  function layout(view:View) {
    rooms[index].exits.forEach((exit,i)=>{
      positionSign(nav.children[i] as HTMLElement,exitSign(index,exit,view.scale),view);
    });
  }
  return {show,layout};
}
