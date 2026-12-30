// Recognition is in CSS pixels. The caller projects the selected point onto
// its floor and can reserve a drag for an inventory item or a moving prop.
export const tapSlop = 10;
export const walkHoldMs = 250;
export const wheelFactor = (e: WheelEvent) => Math.exp(-e.deltaY * (e.deltaMode ? .04 : .0018));

type Point = { x:number; y:number };
type Drag = {
  kind:'pending'|'aim'|'pan';
  start:Point;
  target:Point;
  since:number;
  touch:boolean;
  slid:boolean;
};
type Hooks = {
  cancel():void;
  steer(point:Point):void;
  pan(from:Point,to:Point,ratio:number,pinch:boolean):void;
};

const distance = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.y-b.y);
const timestamp = (e:PointerEvent) => e.timeStamp ?? performance.now();

export function roomGesture(hooks:Hooks) {
  const fingers = new Map<number,Point>();
  let drag:Drag|undefined;
  function clear() {
    fingers.clear();
    drag=undefined;
  }
  function down(e:PointerEvent,p:Point) {
    fingers.set(e.pointerId,p);
    const pan=e.button===2 || fingers.size>1;
    drag={kind:pan?'pan':'pending',start:p,target:p,since:timestamp(e),touch:!e.pointerType || e.pointerType==='touch',slid:false};
    if(pan) hooks.cancel();
    return pan;
  }
  function aim(p:Point) {
    if(!drag || drag.kind==='pan') return;
    drag.kind='aim';
    drag.target=drag.slid?p:drag.start;
    hooks.steer(drag.target);
  }
  function move(e:PointerEvent,p:Point,held=false) {
    const old=fingers.get(e.pointerId);
    if(!old || !drag) return;
    fingers.set(e.pointerId,p);
    let from=old;
    if(drag.kind!=='pan') {
      drag.slid ||= distance(p,drag.start)>=tapSlop;
      if(drag.kind==='aim' || held || timestamp(e)-drag.since>=walkHoldMs || (drag.slid && !drag.touch)) {
        aim(p);
        return;
      }
      if(!drag.slid) return;
      drag.kind='pan';
      hooks.cancel();
      from=drag.start;
    }
    if(fingers.size===1) {
      if(distance(p,from)) hooks.pan(from,p,1,false);
    } else if(fingers.size===2) {
      const other=[...fingers.entries()].find(([id])=>id!==e.pointerId)![1];
      const middle=(a:Point)=>({x:(other.x+a.x)/2,y:(other.y+a.y)/2});
      const ratio=Math.max(1,distance(p,other))/Math.max(1,distance(from,other));
      if(distance(p,from)) hooks.pan(middle(from),middle(p),ratio,true);
    }
  }
  function release(id:number) {
    if(!fingers.delete(id)) return;
    const finished=drag;
    if(!fingers.size) clear();
    return finished;
  }
  return {down,move,release,clear,aim,has:(id:number)=>fingers.has(id),get drag(){return drag;}};
}
