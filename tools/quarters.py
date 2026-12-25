"""Run from the root with Blender 4.5 LTS -b -P tools/quarters.py."""
import sys
import random
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from shift_scene import *

rng = random.Random(17)
plan = json.loads(Path('src/pages/home/quarters.json').read_text())
shop = json.loads(Path('src/pages/lab/komachi.json').read_text())
cols,rows = shop['landing']['x'],plan['rows']
# Include the separate landing in the camera, as in the other Komachi rooms.
total = cols-shop['passage']['x']
w,h = 192+(total+rows)*128,623+(total+rows)*64
out = Path('/tmp/komachi-stage')
out.mkdir(exist_ok=True)
sc.render.resolution_x, sc.render.resolution_y = w,h
cam.data.ortho_scale = w/(128*math.sqrt(2))
cam.location = Vector((total/2,-rows/2,(527+64*(total+rows)/2-h/2)/156.76734)) + direction*40
sc.cycles.samples = 18
sc.world.color = (.095,.145,.24)
slate = mat('Deck',(.082,.116,.156),.38,.43,grain=True)
tile = mat('Enamel',(.094,.16,.205),.28,.49)
from quarters_kit import *
# A cutaway floor cassette with service covers on both visible faces.
box(ink,cols/2,rows/2,-.26,cols,rows,.43,.045)
for x in range(cols):
    for y in range(rows):
        box(slate,x+.5,y+.5,-.05,.994,.994,.1,.016)
        for i in (.07,.93):
            for j in (.07,.93):
                can(iron,x+i,y+j,0,.013,.003)
for left in (True,False):
    def front(m,x,y,z,w,d,h,b=.01):
        if left: box(m,x,rows+y,z,w,d,h,b)
        else: box(m,cols+y,x,z,d,w,h,b)
    for i in range(cols if left else rows):
        front(steel,i+.5,0,-.24,.975,.05,.39)
        front(navy,i+.5,.03,-.25,.875,.04,.30)
        for z in (-.34,-.29,-.24): front(ink,i+.5,.053,z,.69,.012,.024)
        front(silver,i+.5,.035,-.08,.96,.035,.02)
        front(amber if i%2 else aqua,i+.5,.055,-.175,.32,.018,.022)
        for x in (.12,.88):front(silver,i+x,.06,-.25,.03,.015,.04)

# Insulated wall panels, exposed service runs, and corner posts.
for left in (True,False):
    def wall(m,x,y,z,w,d,h,b=.012):
        if left: box(m,y,x,z,d,w,h,b)
        else: box(m,x,y,z,w,d,h,b)
    n = rows if left else cols
    wall(ink,n/2,-.075,1.52,n,.12,3.04)
    for i in range(n):
        for z,h in ((.46,.86),(1.85,1.87),(2.93,.245)):
            wall(blue if z<1 else tile,i+.5,-.012,z,.988,.05,h)
        for z in (.14,.865,2.71):
            for x in (.065,.935):wall(silver,i+x,.018,z,.022,.021,.022)
        wall(iron,i+.5,.04,.09,.99,.08,.14)
        wall(steel,i+.5,.036,2.98,.97,.06,.085)
        wall(aqua if left else amber,i+.5,.062,2.98,.76,.02,.016)
    for z,r,m in [(2.86,.047,iron),(2.765,.023,brass),(.95,.025,iron)]:
        pipe(m,(.066,.066,z),(.066,n,z) if left else (n,.066,z),r)
    for i in range(n+1):wall(steel,i,.076,2.82,.066,.116,.213)
    wall(navy,n,-.02,1.52,.12,.17,3.1)
    wall(silver,n,.068,1.52,.064,.022,2.9)
    for z in (.16,.87,2.7):wall(brass,n,.064,z,.124,.05,.056)

# A narrow view through the louvres onto the neighbouring stack.
box(iron,.045,1.88,1.93,.105,2.42,1.48)
box(glass,.103,1.88,1.93,.016,2.28,1.34)
for i in range(10):
    y=.89+i*.22
    h=rng.uniform(.36,1.19)
    box(navy,.116,y,1.28+h/2,.016,.205,h)
    for j in range(int(h/.106)):
        if rng.random()<.54: box(rng.choice([aqua,aqua,amber]),.129,y,1.32+j*.106,.012,.07,.023)
for z in [1.32,1.75,2.47,2.53,2.59]:
    box(steel,.158,1.88,z,.09,2.32,.044)
for y in [.73,1.9,3.03]:box(iron,.16,y,1.93,.12,.06,1.46)
box(timber,.18,1.88,1.23,.38,2.48,.085)
for y in [2.67,2.75,2.85]:
    box(rng.choice([rust,linen,navy]),.21,y,1.44,.2,.068,rng.uniform(.31,.41))
for y in (1.01,2.39):
    can(cream,.22,y,1.275,.108,.16)
    can(ink,.22,y,1.435,.095,.01)
    for a in range(9):
        pipe(leaf,(.22,y,1.44),(.22+.115*math.sin(a*2),y+.115*math.cos(a*2),1.53+rng.random()*.2),.024)

# Place each assembly relative to its authored origin. The bed ends inside
# its three cells, leaving a full tile for the sliding planter.
bunk(plan)
# Floor mat, stitched border and a pair of slippers.
box(quilt,2.34,2.51,.018,1.65,2.24,.035,.015)
for x in (1.62,3.06):
    box(cream,x,2.51,.038,.014,2.12,.005)
for y in (1.51,1.55,3.47,3.51):box(cream,2.34,y,.038,1.53,.022,.005)
for x in (1.68,1.92):
    box(ink,x,3.22,.081,.19,.408,.079,.04)
    box(rust,x,3.17,.142,.186,.216,.087,.038)
    box(cream,x,3.22,.187,.178,.024,.007)

desk(plan,rng)
locker(plan)
box(orange,4.858,.24,1.948,.24,.033,1.031)
stamp(white,'夜',4.858,.264,2.134,.18)
stamp(white,'KOMACHI',4.858,.264,1.698,.052)
for x in (4.78,4.94):pipe(iron,(x,.146,1.04),(x,.146,2.71),.038)
can(iron,4.535,.57, .958,.198,.056)
can(amber,4.535,.57,1.014,.154,.327)
for z in [1.014,1.109,1.204,1.299,1.344]:can(brass,4.535,.57,z,.16,.012)
can(iron,4.535,.57,1.3443,.158,.036)
cord(ink,[(4.46,.494,1.12),(4.113,.572,1.114),(3.841,.369,.84),(3.782,.388,.095),(3.847,.7,.038),(3.232,.68,.04)],.017)
lamp((4.54,.823,1.43),21,.45,(1,.29,.067),(4.11,1.344,.62))
lamp((4.54,.379,1.53),14,.42,(1,.34,.086),(4.45,.09,2.11))
lamp((.415,1.86,2.11),69,1.65,(.093,.568,1),(1.88,1.61,.3))
lamp((3.5,.637,1.387),6,.53,(.04,.6,1),(2.79,1.035,.85))
lamp((2.9,3.31,5.63),235,4,(1,.744,.528),(2,2,.42))
lamp((6.3,4.52,2.82),157,3,(.35,.68,1),(2.31,1,.6))
lamp((5.38,2.94,1.69),79,1.37,(1,.335,.106),(3.08,2.11,.16))
render_room(out,'quarters')

# Same projection and lights. Isolate moving parts around their attachment points.
for part in sc.objects:
    if part.type not in ('LIGHT','CAMERA'): part.hide_render=True
sc.cycles.samples=6
sc.render.resolution_x=sc.render.resolution_y=384
cam.data.ortho_scale=384/(128*math.sqrt(2))
def layer(name,x,y,z):
    cam.location=Vector((x,-y,z))+direction*40
    render_room(out,name)

spec=plan['stool']
before=set(sc.objects)
low_stool(spec)
for part in set(sc.objects)-before:
    part.location+=Vector((spec['x'],-spec['out'],0))
layer('homeStool',spec['x'],spec['out'],0)
for part in set(sc.objects)-before: part.hide_render=True
before=set(sc.objects)
locker_leaf()
parts=set(sc.objects)-before
pivot=bpy.data.objects.new('hinge',None)
sc.collection.objects.link(pivot)
for part in parts: part.parent=pivot
x,y,z=plan['hinge']
pivot.location=(x,-y,z)
for i in range(9):
    pivot.rotation_euler.z=i*math.pi/16
    layer('locker'+str(i),x-.43,y+.43,z)
