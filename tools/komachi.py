"""Blender 4.5 LTS, run from repository root with the adjacent materials archive."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from komachi_kit import *

plan=json.loads(Path('src/pages/lab/komachi.json').read_text())
kitchen = '--kitchen' in sys.argv
room = plan['kitchen' if kitchen else 'room']
cols,rows = room['columns'],room['rows']
out=Path('/tmp/komachi-stage')
out.mkdir(exist_ok=True)
w,h=192+(cols+rows)*128,623+(cols+rows)*64
sc.render.resolution_x,sc.render.resolution_y=w,h
cam.data.ortho_scale=w/(128*math.sqrt(2))
cam.location=Vector((cols/2,-rows/2,(527+64*(cols+rows)/2-h/2)/156.76734))+direction*40
sc.cycles.samples=16
sc.world.color=(.075,.127,.21)
rng=random.Random(93)
custom={'bench':booth_seat,'windowTable':window_table,'soloTable':window_table,'ticket':ticket_machine,'staffGate':staff_gate,'cupboard':cupboard}
for item in plan['stations' if kitchen else 'furniture']:
    kind=item['kind']
    if kitchen and kind=='bar':
        service_pass(item['x'],item['y'])
    elif kind in custom:
        w0,d0=plan['fixtures'][kind]
        custom[kind](item['x']+w0/2,item['y']+d0/2,w0,d0)
    else:
        furniture(**item)

if kitchen:
    landing=room['sideLanding']
    cols=landing['x']
    box(navy,cols+.5,landing["y"]/2,-.25,1,landing["y"],.46)
    box(teal,cols+.5,0,1.51,1,.13,3.02)
    for z in (1.35,1.47,2.88,3.05): box(brass,cols+.5,.077,z,1,.055,.054)
    for j in range(5): box(wood,cols+.1+j*.2,.082,2.16,.145,.061,1.28)
    entry=None
    door=plan['passage']['y']
else:
    rows -= room['landingDepth']
    entry=room['entranceX']
    door=plan['diningDoorY']
# Slate floor, brass expansion joints and a wave crest set into the stone.
slate=[mat('Deck',pigment(hexcode),.32,.29,grain=True) for hexcode in ('36515c','324c57','384e58')]
box(ink,cols/2,rows/2,-.257,cols,rows,.44)
for x in range(cols):
    for y in range(rows):
        box(floors[(x+y)%len(floors)] if kitchen and y<door else rng.choice(slate),x+.5,y+.5,-.05,.994,.994,.1,.011)
        drum(brass,x+.01,y+.01,.001,.04,.003)
for y in (.05,rows-.06): box(brass,cols/2,y,0,cols-.1,.024,.004)
for x in (.06,cols-.06): box(brass,x,rows/2,0,.026,rows-.1,.004)
if kitchen:
    for i in range(cols*6):
        box(gold if i%2 else ink,(i+.5)/6,door,.004,.155,.066,.008)
    for x in (1.5,2.5,3.5):
        for i in (-1,1): pipe(ice,(x-.1,door+1+.12*i,.008),(x+.02,door+1,.008),.013)
else:
    for r in (.38,.445):
        cord(brass,[(3.5+r*math.cos(i*math.pi/24),3+r*math.sin(i*math.pi/24),.008) for i in range(49)],.011)

for left in (True,False):
    def front(m,u,v,z,w,d,h):
        if left: box(m,u,rows+v,z,w,d,h)
        else: box(m,cols+v,u,z,d,w,h)
    for i in range(cols if left else rows):
        if not kitchen and left and entry<=i<entry+2: continue
        if kitchen and not left:
            if i>=landing['y']: continue
            box(steel,cols+1,i+.5,-.227,.042,.98,.412)
            box(ice,cols+1.025,i+.5,-.16,.02,.57,.029)
            continue
        front(steel,i+.5,0,-.243,.976,.048,.42)
        front(navy,i+.5,.03,-.25,.89,.036,.32)
        for z in (-.34,-.29,-.24): front(ink,i+.5,.052,z,.7,.014,.026)
        front(brass,i+.5,.035,-.076,.97,.033,.031)
        front(ice if i%3 else honey,i+.5,.056,-.161,.49,.022,.024)
        for a in (.12,.88):front(silver,i+a,.06,-.25,.032,.019,.042)

# The east landing uses the same independent passage layer as the quarters.
if not kitchen:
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
# Both doorways now end at the cut edge. The independent landing and
# animated leaf supply the depth without a second floor behind the wall.
y=door
span=plan['serviceDoor']['span']
for a in (y+.045,y+span-.045):
    box(iron,0,a,1.2,.19,.09,2.4)
    box(honey,.105,a,1.18,.012,.016,2.34)
box(ink,0,y+span/2,2.7,.18,span,.66)
box(warm,.105,y+span/2,2.44,.023,span-.16,.045)
lamp((.28,y+.91,2.26),27,1,(1,.36,.09),(.65,y+.34,0))
for z in (2.43,2.96,3.08): box(lacquer,0,y/2,z,.23,y,.1)
if kitchen:
    box(ink,-.094,y/2,1.51,.19,y,3.04)
    for i in range(y*8): box(wood,.017,.064+i*.125,1.6,.062,.098,2.98)
    for i in range(y*4):
        for j in range(5):box(teal,.055,.125+i*.25,1.26+j*.186,.05,.244,.18)
    box(steel,.23,2,2.58,.49,1.91,.64,.05)
    for i in range(9): box(ink,.48,2,2.38+i*.054,.037,1.69,.032)
    box(honey,.45,2,2.245,.059,1.72,.051)
    for i,s in enumerate(('醤油','味噌','塩麺')):
        a=.33+i*.215
        box(cream,.1,a,2.47,.05,.201,.735)
        for j,t in enumerate(s): stamp(ink,t,.129,a,2.68-j*.188,.15,True)
        stamp(lacquer,str(300+100*i),.129,a,2.252,.091,True)
else:
    # The pass is genuinely open. The live kitchen is composited behind it.
    box(ink,-.08,y/2,.557,.16,y,1.12)
    box(wood,-.08,y/2,2.72,.19,y,.65)
    box(iron,-.08,.5,1.66,.19,1,1.61)
    for i in range(6):box(wood,.035,.075+i*.15,1.72,.063,.116,1.46)
    for a in (1,y-.04):box(brass,.026,a,1.76,.13,.06,1.34)
    box(steel,-.033,3,1.123,.102,4,.119)
    box(honey,-.074,3,2.367,.062,3.95,.046)
    for i in range(8):
        a=1.25+i*.49
        box(lacquer if i%2 else teal,-.04,a,2.284,.04,.468,.216)
        stamp(cream,'麺' if i%2 else '小',-.011,a,2.285,.14,True)
    mid=2.57
    box(iron,.108,mid,2.73,.134,3.24,.665)
    box(lacquer,.18,mid,2.73,.035,3.16,.604)
    for z in (2.478,2.991): box(warm,.204,mid,z,.018,3.05,.02)
    stamp(honey,'K O M A C H I',.209,mid,2.726,.385,True)
    for i in (1.05,3,4.92):
        for j,m in enumerate((orange,cream,teal)):
            drum(m,.17+j*.147,i,1.198,.061,.163)
            drum(iron,.17+j*.147,i,1.36,.055,.035)
for a in plan['kitchenLanterns' if kitchen else 'lanterns']: lantern(a,2.444)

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
for a in [cols*i/4 for i in range(5)]:
    box(steel,a,0,1.91,.068,.186,2.12)
    box(brass,a,.101,1.91,.022,.041,2.07)
for i in range(cols):
    box(steel,i+.5,0,3.126,.985,.283,.035)
    box(brass,i+.5,.167,3.072,.981,.014,.025)
    box(ice,i+.5,.17,3.025,.795,.017,.013)
box(steel,0,door+1,3.06,.21,2,.087)
for a,b in [(0,rows),(cols,0),(0,0)]:
    box(iron,a,b,1.548,.175,.175,3.096)
    for z in (.23,1.01,2.94):box(brass,a,b,z,.192,.192,.056)
if kitchen:
    # Copper steam lines and a glowing enamel kitchen sign across the transom.
    for z in (2.82,2.96):
        pipe(brass,(.1,.22,z),(cols-.1,.22,z),.045)
        for i in range(cols): pipe(iron,(i+.43,.22,z),(i+.56,.22,z),.065)
    box(iron,2.5,.23,2.2,2.67,.17,.81,.045)
    box(teal,2.5,.33,2.2,2.54,.06,.71,.036)
    stamp(honey,'K O M A C H I',2.5,.371,2.27,.286)
    stamp(ice,'仕 込 み',2.5,.371,2.025,.155)
    lamp((.72,2,2.12),38,1.1,(1,.38,.09),(.5,2.36,1.35))
else:
    koi(*plan['koi'])
    lamp((2.42,.68,2.12),59,1.86,(1,.186,.033),(2.68,2,0))
for a in (1.36,cols-1):lamp((a,.4,2.47),92,1.86,(.045,.59,1),(a,2.36,0))
lamp((1.17,4.55,4.6),264,4,(1,.674,.407),(1,4,0))
lamp((cols-.9,4.66,4.48),238,3,(1,.557,.272),(cols-2,4,.5))
lamp((cols-1,2.4,4.6),174,2.6,(1,.57,.27),(cols-2,2,1))
lamp((cols+.61,3.72,3.23),206,3,(.183,.624,1),(cols/2,3,.21))
lamp((3.7,7,3.82),163,4,(.45,.67,1),(2,5,1))
render_room(out,'kitchen' if kitchen else 'komachi')
