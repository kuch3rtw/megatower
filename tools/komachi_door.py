"""One sliding shoji and its casing, shared between both ends of the passage."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from komachi_kit import *

plan=json.loads(Path('src/pages/lab/komachi.json').read_text())
spec=plan['serviceDoor']
dining='--dining' in sys.argv
base='dining' if dining else 'service'
w,h=spec['frame']
u,v=spec['anchor']
span=spec['span']
height=spec['height']
out=Path('/tmp/komachi-stage')
out.mkdir(exist_ok=True)
sc.render.resolution_x,sc.render.resolution_y=w,h
cam.data.ortho_scale=max(w,h)/(128*math.sqrt(2))
assert u-span*64==w/2
cam.location=Vector((0,-span/2,(v+span*32-h/2)/156.76734))+direction*40
sc.cycles.samples=16
lamp((2.3,2.4,4.1),102,2,(1,.66,.36),(0,1,1))
lamp((1.7,-1.2,2.64),62,1.8,(.12,.64,1),(0,1,1.4))
lamp((1.5,2.6,.68),17,1.1,(1,.36,.15),(0,1,1.2))

def face(m,y,z,w,h,x=.05,d=.05):
    box(m,x,y,z,d,w,h,.008)

def disc(m,x,y,z,r):
    pipe(m,(x,y,z),(x+.012,y,z),r,64)

def arc(m,x,y,z,r,a,b):
    cord(m,[(x,y+r*math.cos(a+(b-a)*i/28),z+r*math.sin(a+(b-a)*i/28)) for i in range(29)],.009)

# Backlit cedar lattice, enamel wave inlay and a recessed brass pull.
face(timber,1,height/2,span-.075,height,0,.065)
face(teal,1,1.05,1.79,1.94,.04)
face(iron,1,1.15,1.71,1.65,.068)
face(honey,1,1.997,1.74,.345,.055)
for i in range(14): face(wood,.17+.128*i,1.997,.028,.36,.094)
for z in (.08,.29,1.826,1.994,2.161):
    face(brass,1,z,1.84,.035,.104)
for i in range(13):face(wood,.22+i*.13,.184,.078,.152,.093)

crest=span/2
disc(brass,.095,crest,1.221,.51)
disc(lacquer,.11,crest,1.221,.48)
disc(teal if dining else scarlet,.125,crest,1.221,.44)
stamp(honey,'麺' if dining else '蓮',.147,crest,1.247,.569,True)
for row in range(3):
    for i in range(4-row%2):
        for r in (.09,.147,.207):
            arc(gold,.15,.37+.42*i+row%2*.21,.729-.148*row,r,0,math.pi)
for y in (.16,1.84):
    face(brass,y,1.177,.023,2.25,.092)
face(ink,1.709,1.24,.139,.546,.111)
face(brass,1.709,1.24,.071,.414,.14)
face(mint,1.709,1.461,.083,.024,.153)
render_room(out,base+'Leaf')
for o in sc.objects:
    if o.type not in ('CAMERA','LIGHT'): o.hide_render=True

# Runners, brass corner straps, illuminated transom and knotted tassel.
for y in (.035,span-.035):
    face(wood,y,1.28,.124,2.56,.078,.17)
    face(honey,y,1.22,.022,2.32,.172,.016)
    for z in (.097,.252,2.28,2.396):
        face(iron,y,z,.155,.091,.101,.192)
        disc(gold,.2,y,z,.023)
face(ink,1,2.623,2.102,.473,.082,.182)
face(teal if dining else lacquer,1,2.679,2.146,.352,.18,.117)
for i in range(21):face(wood,.008+i*.099,2.672,.059,.322,.247)
face(iron,1,2.896,2.203,.107,.116,.235)
face(gold,1,2.857,2.217,.026,.238)
face(ice if dining else honey,1,2.438,1.89,.038,.185)
face(brass,1,2.672,1.22,.333,.261)
face(ink,1,2.672,1.167,.285,.291)
stamp(honey,'K I T C H E N' if dining else '0 2   /   R E N',.32,1,2.681,.147,True)
for y in (.218,1.782):
    disc(ink,.257,y,2.67,.106)
    disc(gold,.275,y,2.67,.078)
    disc(lacquer,.294,y,2.67,.046)
pipe(brass,(.25,1.829,2.58),(.25,1.829,2.263),.012)
for z,m in [(2.32,lacquer),(2.245,gold),(2.17,lacquer)]: oval(m,.25,1.829,z,.052,.054,.056)
for i in range(-3,4):
    pipe(scarlet,(.25,1.829,2.132),(.25,1.829+i*.017,1.93),.012)
render_room(out,base+'Frame')

# Outboard landing. The frame sits on its outer edge at X=0.
for o in sc.objects:
    if o.type not in ('CAMERA','LIGHT'): o.hide_render=True
depth=-plan['passage']['x']
box(ink,-depth/2,span/2,-.223,depth,span,.398,.024)
for lane in range(span):
    y=lane+.5
    box(steel,-depth/2,y,-.022,depth-.012,.985,.044)
    box(navy,.008,y,-.222,.053,.967,.337)
    box(iron,.045,y,-.21,.025,.85,.25)
    box(brass,.063,y,-.089,.024,.91,.029)
    for z in (-.292,-.246,-.2):
        box(ink,.063,y,z,.021,.681,.022)
    box(honey,.069,y,-.135,.035,.43,.024)
    for x in (-depth+.09,-.09):
        drum(silver,x,y,.002,.023,.006)
for y in (.047,span-.047):
    box(iron,-depth/2,y,.023,depth,.096,.073)
    box(gold,-depth/2,y,.066,depth-.055,.051,.016)
for i in range(6):
    x=-(i+.5)*depth/6
    box(silver,x,span/2,.006,.02,span-.287,.009,.002)
    for y in (.163,span-.163):
        box(honey,x,y,.013,.112,.037,.014,.003)
box(navy,-depth/2,span,-.211,depth,.046,.404)
box(steel,-depth/2,span+.038,-.213,depth-.069,.04,.282)
box(iron,-depth/2,span+.061,-.21,depth-.151,.021,.206)
box(ice,-depth/2,span+.077,-.186,depth*.56,.017,.024)
for x in (-depth+.107,-.107):
    box(brass,x,span+.063,-.203,.048,.045,.243)
for side in (-1,1):
    pipe(honey,(-.63,span/2+.26*side,.019),(-.46,span/2,.019),.023)
render_room(out,'servicePassage')
