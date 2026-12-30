import { expect, it } from 'vitest';
import { Crew, workstation } from '../../../src/pages/sorting/crew';

it('aligns the visor with each sorting sight ray even while the torso is turning', () => {
  const {guards} = new Crew();
  for (let frame=0;frame<=60;frame++) {
    for (const [i,guard] of guards.entries()) {
      const angle = (i ? -1 : 1)*Math.PI*(.5+frame/60);
      guard.update(frame/60,[i,2,angle,1-frame/60],frame>30);
      const forward = 2*16+4;
      const yaw = guard.yaw+Math.atan2(guard.bones[forward],guard.bones[forward+1]);
      expect(Math.sin(yaw)).toBeCloseTo(Math.cos(angle),4);
      expect(Math.cos(yaw)).toBeCloseTo(Math.sin(angle),4);
    }
  }
});

it('matches both ends of the operator seat transition and only reaches at the equipment', () => {
  const weight = (state:string,clock:number) => workstation({state,clock})?.sit ?? 0;
  expect([0,.24,.48].map(t=>weight('rise',t))).toEqual([1,.5,0]);
  expect([0,.24,.48].map(t=>weight('sitdown',t))).toEqual([0,.5,1]);
  expect(workstation({state:'inspect',clock:.6})?.reach).toBe(1);
  expect(workstation({state:'fix',clock:1})?.reach).toBeGreaterThan(0);
  expect(workstation({state:'back',clock:.3})).toBeUndefined();
  const crew = new Crew();
  const staff = {p:[4,8],face:2,clock:0,state:'sit',way:[]};
  crew.updateOperator(0,staff);
  expect(crew.operator.bones[14]).toBeCloseTo(.755/.0119+9);
  expect(crew.operator.bones[19*16+15]).toBe(0);
});
