"""Blender 4.5 LTS, run from repository root with the adjacent materials archive."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from komachi_kit import *

plan=json.loads(Path('src/pages/lab/komachi.json').read_text())
cols,rows=plan['room']['columns'],plan['room']['rows']
out=Path('/tmp/komachi-stage')
out.mkdir(exist_ok=True)
w,h=192+(cols+rows)*128,623+(cols+rows)*64
sc.render.resolution_x,sc.render.resolution_y=w,h
cam.data.ortho_scale=w/(128*math.sqrt(2))
cam.location=Vector((cols/2,-rows/2,(527+64*(cols+rows)/2-h/2)/156.76734))+direction*40
sc.cycles.samples=16
sc.world.color=(.075,.127,.21)
rng=random.Random(93)
for item in plan['furniture']: furniture(**item)

rows -= plan['room']['landingDepth']
entry=plan['room']['entranceX']
# Slate floor, brass expansion joints and a wave crest set into the stone.
slate=[mat('Deck',pigment(hexcode),.32,.29,grain=True) for hexcode in ('36515c','324c57','384e58')]
box(ink,cols/2,rows/2,-.257,cols,rows,.44)
for x in range(cols):
    for y in range(rows):
        box(rng.choice(slate) if x>2 else floors[0],x+.5,y+.5,-.05,.994,.994,.1,.011)
        if x>2: drum(brass,x+.01,y+.01,.001,.04,.003)
for y in (.05,8.94): box(brass,(cols+3)/2,y,0,cols-3.05,.024,.004)
for x in (3,cols-.06): box(brass,x,4.5,0,.026,8.94,.004)
for radius in (1.13,1.22):
    cord(brass,[(4.56+radius*math.cos(i*math.pi/24),2.52+radius*math.sin(i*math.pi/24),.008) for i in range(49)],.014)
for row in range(3):
    for col in range(3-row%2):
        for r in (.12,.21,.3):
            cord(gold,[(4.56+(col-1+row%2*.5)*.6+r*math.cos(i*math.pi/12),2.27+.34*row-r*math.sin(i*math.pi/12),.009) for i in range(13)],.012)
for left in (True,False):
    def front(m,u,v,z,w,d,h):
        if left: box(m,u,rows+v,z,w,d,h)
        else: box(m,cols+v,u,z,d,w,h)
    for i in range(cols if left else rows):
        if left and entry<=i<entry+2: continue
        front(steel,i+.5,0,-.243,.976,.048,.42)
        front(navy,i+.5,.03,-.25,.89,.036,.32)
        for z in (-.34,-.29,-.24): front(ink,i+.5,.052,z,.7,.014,.026)
        front(brass,i+.5,.035,-.076,.97,.033,.031)
        front(ice if i%3 else honey,i+.5,.056,-.161,.49,.022,.024)
        for a in (.12,.88):front(silver,i+a,.06,-.25,.032,.019,.042)

# Two-cell landing along the front edge, beyond the dining room.
box(navy,entry+1,rows+.5,-.226,2,1,.418)
for lane in range(2):
    x=entry+lane+.5
    box(steel,x,rows+.5,-.036,.984,.989,.072)
    box(iron,x,rows+1.018,-.22,.93,.055,.32)
    for z in (-.234,-.298): box(ink,x,rows+1.05,z,.753,.016,.028)
    box(honey,x,rows+1.05,-.149,.53,.024,.021)
    for i in range(6):box(silver,x,rows+.095+i*.16,.004,.825,.021,.009)
for x in (entry+.045,entry+1.955):
    box(gold,x,rows+.5,.017,.058,.98,.034)
    for i in range(5):box(ice,x,rows+.1+i*.2,.041,.039,.115,.012)
for side in (-1,1):
    pipe(honey,(entry+1+.24*side,rows+.34,.019),(entry+1,rows+.53,.019),.025)
# Recess with a real floor and return wall behind the kitchen opening.
y=plan['passage']['y']
x=plan['passage']['x']
box(iron,x/2,y+1,-.05,-x,2,.1)
box(navy,x,y+1,1.19,.08,2,2.38)
box(steel,x/2,y,1.19,-x,.09,2.38)
box(ink,x/2,y+1,2.43,-x,2,.12)
for i in range(8): box(silver,-.0625-i*.125,y+1,.002,.058,2,.005)
for a in (y+.045,y+1.955):
    box(iron,0,a,1.2,.19,.09,2.4)
    box(honey,.105,a,1.18,.012,.016,2.34)
    box(warm,x/2,a,.022,-x,.032,.022)
box(ink,0,y+1,2.7,.18,2,.66)
box(warm,.105,y+1,2.44,.023,1.84,.045)

lamp((-.48,1,1.91),24,1,(1,.36,.09),(-.54,.34,0))

# Kitchen pass and lacquered slats.
box(ink,-.094,5.5,1.51,.19,7,3.04)
for i in range(56):
    box(wood,.017,2.064+i*.125,1.6,.062,.098,2.98)
for i in range(28):
    for j in range(4):box(teal,.055,2.125+i*.25,1.26+j*.186,.05,.244,.18)
for z in (1.94,2.96,3.08): box(lacquer,0,5.5,z,.23,7,.1)
box(iron,.108,5,2.48,.134,3.24,.829)
box(lacquer,.18,5,2.48,.035,3.16,.754)
for z in (2.146,2.814): box(warm,.204,5,z,.018,3.05,.02)
stamp(honey,'K O M A C H I',.209,5,2.477,.385,True)
for i,s in enumerate(('醤油','味噌','塩麺','焼豚','玉子')):
    a=2.2+i*.215
    box(cream,.1,a,2.47,.05,.201,.735)
    for j,t in enumerate(s): stamp(ink,t,.129,a,2.68-j*.188,.15,True)
    stamp(lacquer,str(300+100*i),.129,a,2.252,.091,True)
box(steel,.23,7.56,2.515,.49,1.63,.69,.05)
for i in range(9): box(ink,.48,7.56,2.297+i*.054,.037,1.44,.032)
box(honey,.45,7.56,2.176,.059,1.49,.051)
for a in plan["lanterns"]: lantern(a,2.444)

# Panoramic illuminated skyline behind the hanging koi.
sky=mat('Dusk',(.01,.085,.17),.06,.36,.82)
city=mat('Tower',(.003,.019,.059),.17,.48,.53)
lit=mat('Offices',(.034,.32,.54),0,.39,1.24)
box(sky,cols/2,-.14,1.51,cols,.112,3.02)
for i in range(cols*3):
    a=.17+i/3
    levels=rng.randint(3,14)
    box(city,a,-.063,.85+levels*.071,.322,.036,levels*.142)
    for j in range(levels):
        for k in (-1,0,1):
            if rng.random()<.39:box(lit if rng.random()<.95 else honey,a+k*.094,-.039,.9+j*.142,.054,.013,.024)
    if i%4==0: box(scarlet,a,-.032,.88+levels*.142,.036,.03,.046)
box(navy,cols/2,0,.42,cols,.21,.84)
for i in range(cols*5):box(wood,.1+.2*i,.115,.38,.158,.074,.72)
for z in (.12,.811,3.048):box(iron,cols/2,0,z,cols,.325,.169)
for z in (.19,.9,2.96):box(ice,cols/2,.141,z,cols-.12,.032,.026)
for a in (0,1.35,3.08,4.81,6.55,7.94):
    box(steel,a,0,1.91,.068,.186,2.12)
    box(brass,a,.101,1.91,.022,.041,2.07)
for i in range(cols):
    box(steel,i+.5,0,3.126,.985,.283,.035)
    box(brass,i+.5,.167,3.072,.981,.014,.025)
    box(ice,i+.5,.17,3.025,.795,.017,.013)
box(steel,0,1,3.06,.21,2,.087)
for a,b in [(0,9),(cols,0),(0,0)]:
    box(iron,a,b,1.548,.175,.175,3.096)
    for z in (.23,1.01,2.94):box(brass,a,b,z,.192,.192,.056)
koi(*plan["koi"])
for a in plan['shelves']:
    box(wood,a,.269,.863,.54,.56,.08)
    box(brass,a,.413,.799,.062,.234,.06)
    drum(cream,a,.33,.903,.147,.217)
    for j in range(11):
        u=rng.uniform(-.24,.24)
        cord(teal,[(a,.33,1.1),(a+u*.44,.33,1.295),(a+u,.36,1.26+rng.random()*.32)],.019)
# Worktop lights, spill from the aquarium and pendant.
lamp((3.42,.68,2.12),59,1.86,(1,.186,.033),(3.68,2,0))
for a in (1.36,5.99):lamp((a,.4,2.47),104,1.86,(.045,.59,1),(a,2.36,0))
lamp((1.17,5.55,4.6),264,4,(1,.674,.407),(1,5,0))
lamp((5.72,6.66,4.48),291,3,(1,.557,.272),(6.9,6,.5))
lamp((7.31,2.4,4.6),207,2.6,(1,.57,.27),(7,2,1))
lamp((9.61,4.72,3.23),206,3,(.183,.624,1),(4.5,4.2,.21))
lamp((4.7,10,3.82),163,4,(.45,.67,1),(2,6,1))
render_room(out,'komachi')
