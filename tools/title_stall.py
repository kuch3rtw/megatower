"""Non-playable Komachi counter vignette, centred on the stool pivot."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from komachi_kit import *

plan=json.loads(Path('src/pages/home/title-scene.json').read_text())
w,h=plan['size']
u,v=plan['seat']
tile=plan['tile']
sc.render.resolution_x,sc.render.resolution_y=w,h
cam.data.ortho_scale=w/(tile*math.sqrt(2))
cam.location=Vector((0,0,(v-h/2)/(tile*math.sqrt(1.5))))+direction*40
sc.world.color=(.10,.16,.26)
size=plan['floor']
edge=size/2
box(ink,0,0,-.099,size,size,.16,.034)
for i in range(13):
    step=size/13
    box(timber if i%3 else wood,0,(i-6)*step,-.02,size,step-.005,.04,.004)
for axis in range(2):
    def front(m,p,z,d,length,height):
        if axis:box(m,p,edge,z,length,d,height)
        else:box(m,edge,p,z,d,length,height)
    front(lacquer,0,-.097,.03,size,.155)
    for z in (-.032,-.165):front(brass,0,z,.037,size,.013)
    for i in range(-9,10):front(wood,i*.13,-.1,.04,.086,.102)
# Open service counter with a warm strip under its lip and a brass foot rail.
x,y,z=plan['counter']
box(lacquer,x,y,.43,.48,2.4,.86)
for j in range(-15,16):box(wood,x+.242,y+j*.076,.45,.024,.048,.8)
box(iron,x,y,.848,.56,2.48,.064)
box(honey,x+.28,y,.85,.013,2.38,.014)
box(wood,x,y,z-.033,.672,2.51,.066)
for s in [-1,1]:
    box(brass,x+s*.3,y,z,.014,2.43,.004)
    pipe(brass,(x+.24,s,.19),(x+.39,s,.19),.023)
pipe(brass,(x+.39,-1,.19),(x+.39,1,.19),.03)
for i in range(2):
    drum(ink,x,-.06-i*.46,z,.19,.012)
    drum(brass,x,-.06-i*.46,z+.012,.164,.004)
    drum(iron,x,-.06-i*.46,z+.016,.155,.004)
# Stack of individual ramen bowls, tea cups and condiments.
for i in range(4):
    a=z+i*.044
    drum(paper,x-.12,-.98,a,.123,.064)
    drum(teal,x-.12,-.98,a+.06,.132,.022)
    drum(cream,x-.12,-.98,a+.082,.12,.004)
for j,m in enumerate([teal,lacquer,ink]):
    a=x+(j-1)*.172
    drum(m,a,.32,z,.072,.21)
    if j:drum(gold,a,.32,z+.21,.06,.044)
    else:
        for i in range(8):
            pipe(wood if i%2 else gold,(a,.32,z+.14),(a+.023*(i-4),.35-.02*(i%3),z+.41+.032*(i%3)),.008)
box(timber,-1.184,.94,1.445,.081,.091,1.08)
lx,ly,lz=plan['lantern']
lantern(ly,lz,lx,1.97,-1.184)
# Small noren under a backlit enamel sign.
sx,sy,sz=plan['sign']
for a in [sx-.76,sx+.76]:
    box(timber,a,sy,.833,.095,.105,1.666)
    for b in [.15,1.27,1.62]:box(brass,a,sy,b,.104,.116,.044)
box(iron,sx,sy,sz,1.665,.14,.42)
box(brass,sx,sy+.067,sz,1.602,.02,.366)
box(sign,sx,sy+.08,sz,1.562,.018,.331)
stamp(honey,'KOMACHI',sx,sy+.095,sz,.281)
box(warm,sx,sy+.052,1.279,1.45,.045,.02)
for i,ch in enumerate('こまち'):
    a=sx+(i-1)*.496
    box(teal,a,sy,1.011,.477,.03,.573)
    stamp(cream,ch,a,sy+.021,1.022,.244)
    for b in [.77,.796]:box(cream,a,sy+.019,b,.477,.009,.009)
    for j in [-1,1]:box(blue,a+.176*j,sy+.02,1.244,.053,.019,.119)
box(wood,sx,sy,.291,1.52,.104,.582)
for i in range(-9,10):box(timber,sx+.078*i,sy+.055,.29,.052,.045,.564)
box(wood,sx,sy,.595,1.57,.196,.05)
lamp((.5,-.87,1.27),8,.8,(1,.25,.04),(.5,-1.2,.7))
lamp((1.7,1.3,4.2),164,3,(1,.77,.56),(0,0,0))
lamp((2,-2.5,2.4),93,2,(.16,.68,1),(0,0,.8))
out=Path('/tmp/komachi-stage')
out.mkdir(exist_ok=True)
render_room(out,'titleStall')
