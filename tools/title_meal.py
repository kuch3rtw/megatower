"""Combine the existing runner, Komachi stool and chef utensils for the title render only."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from komachi_kit import furniture, sc, iron, brass, steel, wood, lacquer, orange
from crew_kit import *

utensils()
parts[:]=[p for p in parts if p[0]<=20]
# Keep the stool in the same depth pass as Ren's shins.
before=set(sc.objects)
furniture('stool',-.5,-.5,0)
colors={iron:'192338',brass:'bc7540',steel:'4f6984',wood:'994b28',lacquer:'921c19',orange:'f24c28'}
for o in sorted(set(sc.objects)-before,key=lambda ob:ob.name):
    o.data.transform(Matrix.Scale(1/.0119,4) @ Matrix.Translation(o.location))
    parts.append((21,o,colors[o.data.materials[0]],1))
# Flip-up terminal attached to the wrist. The hinge stays fixed as the screen opens.
plate(22,ink,0,0,0,17,13,4)
plate(22,silver,0,0,2,14,9,1)
pipe(22,'53ffe3',(-7,5,3),(7,5,3),1.1,2)
plate(23,'14344b',0,0,10,26,2,20)
plate(23,'16788c',0,1.1,10,23,.4,17,finish=2)
for i in [-1,1]:
    pipe(23,'50edee',(i*12,1,1),(i*12,1,19),.65,2)
    pipe(23,'50edee',(i*12,1,19),(-i*12,1,19),.5,2)
for i,w in enumerate([14,18,11,16]):
    plate(23,'9cfff0',-9+w/2,1.5,5+i*3.1,w,.4,1.15,finish=2)
plate(23,'ff7836',7,1.5,15,4,.5,3,finish=2)
# Bare face under the removable respirator. The short noodle span goes
# from the chopsticks to the mouth while the remaining strands hang down.
plate(2,'632622',0,15.85,7.8,5.6,1.3,1.95,.55)
pipe(24,'ffce62',(0,0,0),(0,0,-10),.94)
export('meal')
# Discard equipment triangles, whose joint slots carry the meal in this shot.
runner,meal=[path.read_bytes() for path in (Path('art/shift/runner.bin'),directory/'meal.bin')]
def split(data):
    count=struct.unpack_from('<I',data)[0]
    return count,data[4:4+count*14],struct.iter_unpack('<3H',data[4+count*14:])
n,body,tris=split(runner)
k,extra,props=split(meal)
assert n+k<=65536
with open(directory/'supper.bin','wb') as f:
    f.write(struct.pack('<I',n+k)+body+extra)
    for tri in tris:
        a=tri[0]*14
        joint=body[a+9]
        if joint>=17:continue
        if joint==2 and body[a+10:a+13].hex() in ('0c1220','1b2633','56657a'):
            # Retain hair, eyes and earpieces, remove only the lower face gear.
            if all(struct.unpack_from('<h',body,i*14+4)[0]<=1000 for i in tri):continue
        f.write(struct.pack('<3H',*tri))
    for tri in props:f.write(struct.pack('<3H',*(n+i for i in tri)))
