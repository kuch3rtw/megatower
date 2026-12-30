import plan from '../shift/sorting/layout.json';
import { AreaCamera, floorCentre } from '../../shared/ren/room-camera.ts';

export function railTarget(layout) {
  const [a,b] = layout.rail;
  return {cell:[(a[0]+b[0])/2,(a[1]+b[1])/2], height:.54, radius:.56};
}

// Fit the sorting platform inside #stage. The compact portrait layout needs
// more clearance for the feedback row. Canvas coordinates are twice CSS pixels.
function composeSorting(width,height,base) {
  const compact = height <= 2*300;
  const scale = Math.min(width/11.18,height/10.84,compact ? base*1.055 : Infinity);
  // From the floor centre to the lower edge of the illuminated fascia.
  const clearance = Math.max(0,height/2 - 5.04*scale);
  const shiftY = Math.min(height*.13,clearance*.86);
  return {scale, shiftY:2*Math.round(shiftY/2)};
}

export function sortingCamera(layout, project, sorting, vault, links) {
  const target = railTarget(layout);
  const [x,y] = project(target.cell);
  const exits = [{x, y:y-target.height, radius:target.radius}];
  // The freight span extends manual panning only. It is neither floor nor an exit.
  const centre = floorCentre(layout.room, project);
  const reach = plan.line.exception.map(cell => project(cell)[0] - centre.x);
  const areas = [
    {
      exits,
      centre,
      compose:composeSorting,
      limits:{left:-4.6,right:Math.max(4.65,...reach),top:-3.75,bottom:4.52},
      contains: p => sorting.has(p.join()) || (links.has(p.join()) &&
        ((p[1] >= 0 && p[0] >= -2) || (p[1] >= -3 && p[0] >= 1))),
    },
    {
      exits,
      centre:floorCentre(layout.store, project),
      limits:{left:-5.25,right:5.4,top:-2.5,bottom:3},
      contains: p => vault.has(p.join()),
    },
  ];
  // Stopping on the near side or merely panning never reveals the vault.
  const approach = progress => ({
    from:0, to:1,
    progress(pos, route, active) {
      const t = progress(pos, route[0], active);
      if (t === undefined) return;
      if (route.some(p => (active ? sorting : vault).has(p.join()) ||
          (active && links.has(p.join())))) return t;
    },
  });
  const shaft = approach(([x,y],next) => {
    if (next && next[0] !== x && next[1] !== y) return (-y-2.7)/1.6;
  });
  const bridge = approach(([x,y],_,active) => {
    if (active ? x === 1 && y >= -5 : x >= .95 && x <= 2.05 && y < -3)
      return (-y-3)/1.4;
  });
  const rail = approach(([x,y],_,active) => {
    // On the return vault ownership lasts until landing. Keep the camera
    // at sorting while Ren crosses the final horizontal segment.
    if (active && y===target.cell[1] && Math.abs(x-target.cell[0])<=.5) return 0;
    if (x === -3 && (active ? y >= -1 : y < 1)) return (1-y)/1.4;
  });
  return new AreaCamera(areas,[shaft,bridge,rail], {
    vaultFront:{hiddenIn:1, clearAt:.8},
  });
}
