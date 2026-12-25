import { expect, it } from 'vitest';
import { boardPoint, cabinOffset, cabin, floor, landing, platform, returnCell, routeTo } from '../../../src/pages/home/transfer';
import lobby from '../../../src/pages/home/lobby.json';
import { project } from '../../../src/pages/lab/camera';
import { Game, fixed } from '../../../src/entities/shift';

it('совмещает оба угла порога и место пассажира на обоих этажах',()=>{
  for (const technical of [false,true]) {
    const room=technical ? landing : lobby;
    const offset=cabinOffset(technical);
    expect(room.lift.span).toBe(cabin.columns);
    for(const x of [0,cabin.columns]) {
      const [u,v]=project(cabin,x,cabin.rows);
      expect([u+offset.x,v+offset.y]).toEqual(project(room,room.lift.x+x,room.lift.y));
    }
    const p=boardPoint(technical,1);
    const [u,v]=project(cabin,cabin.stop.x+.5,cabin.stop.y+.5);
    expect([u+offset.x,v+offset.y]).toEqual(project(room,p.x+.5,p.y+.5));
  }
});
it('связывает кабину с начальной позицией миссии, не пересекая пустоту',()=>{
  const start=landing.lift, end=platform.stop;
  expect(routeTo(start,end)?.at(-1)).toEqual(end);
  expect(routeTo(end,start)?.at(-1)).toMatchObject({x:start.x,y:start.y});
  expect(routeTo(start,{x:1,y:floor.rows-1})).toBeUndefined();
  const g=new Game([]);
  g.lift.board();
  for(const a of ['x','y'] as const)
    expect(end[a]+.5-platform[a]-platform.span/2).toBe(g.player.pos[a]-fixed.lift[a]);
});

it('сохраняет клетку при спуске и оставляет путь к пассажирскому лифту',()=>{
  for (let x=-1;x<=1;x++) for (let y=-1;y<=1;y++) {
    const cell=returnCell({x,y});
    expect(cell).toEqual({x:platform.x+1+x,y:platform.y+1+y});
    expect(routeTo(cell,landing.lift)?.at(-1)).toMatchObject({x:landing.lift.x,y:landing.lift.y});
  }
});
