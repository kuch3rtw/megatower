import { dimensions, heightUnit, project } from './camera';
import type { Room } from './layout';

const diagonal = Math.sqrt(3/8);
export type Layer = 'floor' | 'body' | 'meal';

// Same orthographic ray as tools/komachi.py. Along that ray the camera
// advances half a metre vertically for every metre of depth.
export function depthPlane(room: Room, x: number, y: number) {
  const [,v] = project(room,x,y);
  const [,center] = project(room,room.columns/2,room.rows/2);
  const z = (center-dimensions(room).height/2)/heightUnit;
  const foot = 40 - diagonal*(x+y-(room.columns+room.rows)/2) + .5*z;
  return (row: number, layer: Layer) => {
    const dy = row-v;
    const floor = foot - dy*diagonal/64;
    const plane = foot + dy*.5/heightUnit;
    // Ignore floor quantisation, tile seams and the full forward stride.
    let limit = plane-.12;
    if (layer === 'floor') limit = floor;
    if (layer === 'meal') limit = Math.min(plane-.32,floor-2*1.24);
    return {limit:(Math.min(limit,floor-.12)-32)*16, floor:(floor-32)*16, floorLimit:(floor-.12-32)*16, foot:(foot-32)*16};
  };
}

export type PoseDepth = {
  pixels:Uint8Array; width:number; offset:number; lift:number; shift:number; mirror:boolean;
  door?:{pixels:Uint8Array; width:number; left:number; top:number};
};

// Actor samples measure distance towards the camera from the feet at 1/64.
// Blender stores camera distance from 32 at 1/16. Allow one quantisation step
// where the shoes touch the floor or fingers rest on the work surface.
export function poseLimit(foot:number, sample:number, lift:number) {
  return foot - (sample-64)/4 - 8*lift - 1;
}
