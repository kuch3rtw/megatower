"""Moving door depth in kitchen coordinates. Match komachi-cold/door.py."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from shift_scene import bpy, direction, json, math, np, png, Vector
from mathutils import Matrix
from mathutils.bvhtree import BVHTree

plan=json.loads(Path('src/pages/lab/komachi.json').read_text())
fridge,=[item for item in plan['stations'] if item['kind']=='komachi']
room=plan['kitchen']
out=Path('/tmp/komachi-stage/depth')
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.open_mainfile(filepath=str(Path('../megastack-materials/art/komachi-cold/Komachi.blend').resolve()))
root=bpy.data.objects['KOMACHI | 02']
root.rotation_euler.z=math.radians(fridge['angle'])
pin=Vector((.436,-.413,0))
graph=bpy.context.evaluated_depsgraph_get()
verts,faces=[],[]
for part in root.children:
    x,y,z=part.location
    if not (part.name.startswith('Check') or (.96<z<2.11 and y<-.37 and abs(x)<.42)): continue
    mesh=part.evaluated_get(graph).to_mesh()
    offset=len(verts)
    verts.extend(part.matrix_local @ v.co for v in mesh.vertices)
    faces.extend(tuple(offset+i for i in f.vertices) for f in mesh.polygons)
# The colour frames are centred on the appliance at (256,496).
unit=128*math.sqrt(1.5)
camera=Vector((room['columns']/2,-room['rows']/2,215.5/unit))+direction*40
origin=Vector((fridge['x']+.5,-fridge['y']-.5,0))
right=Vector((1,1,0))/256
down=Vector((.25,-.25,-math.sqrt(.375)))/128
for step in range(7):
    turn=Matrix.Rotation(math.radians(15*step),3,'Z')
    points=[origin+root.matrix_world.to_3x3() @ (pin+turn @ (v-pin)) for v in verts]
    tree=BVHTree.FromPolygons(points,faces)
    depth=np.full((608,512),255,dtype=np.uint8)
    base=origin+direction*(camera-origin).dot(direction)
    for y in range(608):
        start=base+down*(y+.5-496)-right*255.5
        for x in range(512):
            hit=tree.ray_cast(start+right*x,-direction)[3]
            if hit is not None:depth[y,x]=round((hit-32)*16)
    assert np.any(depth<255)
    png(out/f'door_{step}.png',depth)
