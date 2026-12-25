import { expect, it } from 'vitest';
import { depthPlane, poseLimit } from '../../../src/pages/lab/depth';
import { project } from '../../../src/pages/lab/camera';
import { kitchen, room } from '../../../src/pages/lab/komachi';

it('changes sides at the ticket dispenser without cutting shoes on floor tiles', () => {
  const [,top] = project(room,3.5,4.5,1.67);
  const ticket = (39.8125-32)*16; // Blender Z sample at the centre of its lid.
  expect(ticket).toBeLessThan(depthPlane(room,3.5,3.5)(top,'body').limit);
  expect(ticket).toBeGreaterThan(depthPlane(room,3.5,5.5)(top,'body').limit);
  const [,feet] = project(room,3.5,5.5);
  for (const layer of ['body','floor'] as const) {
    const {limit,floor} = depthPlane(room,3.5,5.5)(feet+48,layer);
    expect(Math.round(floor)).toBeGreaterThan(limit);
  }
});

// Paired actor and furniture samples from the baked camera. A smaller
// distance is closer to the viewer. Keep both sides of each contact.
it('hides the far boot behind the stool while keeping the near boot and hip', () => {
  const {foot} = depthPlane(room,1.41,4.5)(818,'body');
  expect(148).toBeLessThan(poseLimit(foot,51,.264));
  expect(163).toBeGreaterThan(poseLimit(foot,58,.264));
  expect(154).toBeGreaterThan(poseLimit(foot,98,.264));
});

it('separates the apron and reaching hand at the same serving counter', () => {
  const {foot} = depthPlane(kitchen,4.619,2.5)(0,'body');
  expect(107).toBeLessThan(poseLimit(foot,111,0));
  expect(116).toBeGreaterThan(poseLimit(foot,132,0));
});
