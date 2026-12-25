// Reuse the two exported Blender meshes. The meal and K-17 share joint 19.
import { readFileSync, writeFileSync } from 'node:fs';
const vertices=[], indices=[];
function append(path, include) {
  const mesh=readFileSync(path);
  const end=4+14*mesh.readUInt32LE(0);
  const remap=new Map();
  for(let offset=4;offset<end;offset+=14) {
    if(!include(mesh[offset+9])) continue;
    remap.set((offset-4)/14,vertices.length);
    vertices.push(mesh.subarray(offset,offset+14));
  }
  for(let offset=end;offset<mesh.length;offset+=2) {
    const id=remap.get(mesh.readUInt16LE(offset));
    if(id!==undefined) indices.push(id);
  }
}
append('../megastack-materials/night-crew/art/shift/mechanic.bin',joint=>joint<15);
append('art/shift/runner.bin',joint=>joint===19);
const header=Buffer.alloc(4);
header.writeUInt32LE(vertices.length);
writeFileSync('art/home/contact.bin',Buffer.concat([header,...vertices,Buffer.from(new Uint16Array(indices).buffer)]));
