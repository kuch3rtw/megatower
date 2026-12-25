import { describe, expect, it } from 'vitest';
import { actions, fixtureAt, focus, FurnitureAction, stool, type Fixture } from '../../../src/pages/home/furnishings';
import { project, heightUnit } from '../../../src/pages/lab/camera';
import plan from '../../../src/pages/lab/komachi.json';
import { rooms } from '../../../src/pages/home/route';

describe('Мебель в каморке', () => {
  it('оставляет центры предметов вне силуэта двери и различает монитор, клавиатуру и доску', () => {
    const room=rooms[0], [a,b]=project(room,room.columns,plan.landing.y);
    for (const id of Object.keys(actions) as Fixture[]) {
      const [x,y]=focus(id);
      expect(fixtureAt(x,y)).toBe(id);
      const along=a-x;
      expect(along<0 || along>128*plan.serviceDoor.span || b+along/2-y>heightUnit*plan.serviceDoor.height+60).toBe(true);
    }
    expect(fixtureAt(...project(room,stool.x,.75,1))).toBe('desk');
    expect(fixtureAt(...project(room,stool.x,stool.out,stool.height),1)).toBe('desk');
  });

  it('сначала выдвигает табурет, при уходе сначала встаёт и только потом убирает его', () => {
    const state=new FurnitureAction();
    state.start('desk');
    for (const leaving of [false,true]) {
      if (leaving) state.leave();
      for(let i=0;i<100;i++) {
        state.tick(.02);
        if(state.pose.sit>0) expect(state.slide).toBe(1);
      }
      expect(state.pose.sit).toBe(leaving ? 0 : 1);
    }
    expect(state.current).toBeUndefined();
    expect(state.slide).toBe(0);
  });

  it('закрывает сейф даже при отмене в середине движения', () => {
    const state=new FurnitureAction();
    state.start('safe');
    state.tick(.65);
    expect(state.door).toBeGreaterThan(0);
    state.leave();
    state.tick(.7);
    expect(state.door).toBe(0);
    expect(state.current).toBeUndefined();
  });
});

it('держит таз выше верхней складки одеяла, а колени за краем кровати', () => {
  const state=new FurnitureAction();
  state.start('bunk');
  state.tick(1);
  const hipX=actions.bunk.at.x+.5+state.pose.dx;
  // blanket() in quarters_kit.py peaks at .816 + .018 + .01 + .018.
  expect(state.pose.height).toBeGreaterThanOrEqual(.856);
  expect(hipX).toBeLessThan(1.35);
  expect(hipX+.32).toBeGreaterThan(1.35);
});
