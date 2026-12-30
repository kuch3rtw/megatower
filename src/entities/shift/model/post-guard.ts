import { Guard } from './guard';
import { checkSound, detained, investigationTime, movePursuit, pursue } from './guard-actions';
import { type Point, reactionTime, round, same } from './world';

type Target = {pos:Point; quiet:boolean; exposed:boolean};

type Post = {
  clear(from:Point, to:Point, quiet:boolean):boolean;
  open(to:Point):boolean;
  next(from:Point, to:Point):Point|undefined;
};

// A permanent post needs no warehouse-specific doors, equipment or radio.
export class PostGuard extends Guard {
  moving = true;
  private postStep?: Point;
  private searchLeft = 0;
  private returning = false;
  private readonly sight = { patrol:{mode:'patrol' as const, busy:false}, props:{power:true} };
  get range() { return this.rangeFor(this.sight); }
  get spread() { return this.spreadFor(this.sight); }
  set lit(power:boolean) { this.sight.props.power = power; }

  seesPoint(post:Post, pos:Point, quiet:boolean) {
    return this.inSector(this.sight,pos) && post.clear(this.pos,pos,quiet);
  }

  listen(post:Post, source:Point, radius:number, time:number) {
    if (!radius || !this.hear({ ...this.sight, time, events:{
      soundBlocked: () => !post.clear(this.pos, source, false)
    }}, source, radius, this.inside)) return false;
    this.searchLeft = investigationTime;
    this.returning = true;
    this.wait = 0;
    this.postStep = undefined;
    return true;
  }

  tick(post:Post, dt:number, player:Target) {
    const before = this.pos;
    const event = this.react(post,dt,player);
    this.moving = !same(before,this.pos);
    return event;
  }

  private react(post:Post, dt:number, player:Target) {
    const {pos,quiet,exposed} = player;
    const reach = () => post.clear(this.pos, pos, true);
    const seen = exposed && this.seesPoint(post,pos,quiet);
    const {contact,identified} = this.detect(dt,pos,exposed,reach,seen,false,
      () => this.recognitionDelay({...this.sight,player},true));
    if (this.pursuit || identified) {
      const started = !this.pursuit;
      if (started) {
        this.startPursuit(round(pos),reactionTime);
        this.sound = this.postStep = undefined;
        this.returning = true;
      }
      let caught = false;
      pursue(this,pos,contact,dt,{
        capture: visible => caught = detained(this,pos,visible && exposed,dt,reach),
        move: (goal,visible,urgent) => movePursuit(this,goal,visible,urgent,dt,post.next,(_,to)=>post.open(to)),
        finish: () => this.endPursuit()
      });
      if (caught) return 'caught';
      if (started) return 'identified';
      if (!this.pursuit) return 'escaped';
      return;
    }
    const next = (from:Point,to:Point) => same(from,round(from)) ? post.next(from,to) : round(from);
    if (this.postStep && !post.open(this.postStep)) this.postStep = undefined;
    if (this.sound) {
      const result = checkSound(this,this.searchLeft,dt,next,this.postStep);
      this.searchLeft = result.remaining;
      this.postStep = result.waypoint;
    } else if (this.returning) {
      if (same(this.pos,this.stop.p)) {
        this.returning = false;
        this.waitAt();
      } else {
        this.postStep ??= next(this.pos,this.stop.p);
        if (this.postStep && this.walkTo(this.postStep,dt)) this.postStep = undefined;
      }
    } else if (this.wait > 0) {
      this.turn(this.stop.face,dt);
      if (!this.countDown(dt)) this.nextStop();
    } else if (this.walkTo(this.stop.p,dt)) this.pauseFor(this.stop.wait);
  }
}
