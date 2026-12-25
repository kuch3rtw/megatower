"""Public lobby. The east edge can grow without moving either doorway."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from lobby_kit import *

plan=json.loads(Path('src/pages/home/lobby.json').read_text())
cols,rows=plan['columns'],plan['rows']
out=Path('/tmp/komachi-stage')
out.mkdir(exist_ok=True)
w,h=192+(cols+rows)*128,623+(cols+rows)*64
sc.render.resolution_x,sc.render.resolution_y=w,h
cam.data.ortho_scale=w/(128*math.sqrt(2))
cam.location=Vector((cols/2,-rows/2,(527+64*(cols+rows)/2-h/2)/156.76734))+direction*40
sc.cycles.samples=14
sc.world.color=(.092,.134,.22)
for item in plan['furniture']: furniture(**item)
for fixture in plan['fixtures']:
    args=fixture.copy()
    {'bench':bench,'lockers':lockers}[args.pop('kind')](**args)
lift(**plan['lift'])

stone=[mat('Deck',pigment(c),.39,.29,grain=True) for c in ('42556a','44596a','485c6f')]
box(ink,cols/2,rows/2,-.257,cols,rows,.44)
for i in range(cols):
    for j in range(rows):
        box(rng.choice(stone),i+.5,j+.5,-.05,.994,.994,.1,.013)
        for k in (.072,.928): drum(iron,i+k,j+.078,0,.019,.004)
for left in (True,False):
    def front(m,u,v,z,w,d,h):
        if left: box(m,u,rows+v,z,w,d,h)
        else: box(m,cols+v,u,z,d,w,h)
    for i in range(cols if left else rows):
        front(steel,i+.5,0,-.224,.977,.057,.408)
        front(navy,i+.5,.039,-.225,.904,.036,.319)
        for z in (-.298,-.241): front(ink,i+.5,.064,z,.73,.02,.026)
        front(ice if i%3 else honey,i+.5,.065,-.151,.485,.021,.029)
        for a in (.135,.865):front(brass,i+a,.071,-.22,.04,.019,.122)
# A through lane, with a matching end joint wherever the east edge moves.
extension=plan['expansion']
lane=extension['y']+extension['span']/2
for s in (-1,1):
    y=lane+s*.725
    box(brass,cols/2+.735,y,.006,cols-1.48,.036,.008)
    for i in range(2,cols):box(ice,i+.22,y,.012,.207,.015,.006)
for x in [2.4,6.6,7.15,cols-.46]:
    for s in (-1,1): pipe(gold,(x-.19,lane+s*.31,.016),(x+.045,lane,.016),.036)
for radius in (.88,.967):
    cord(brass,[(4.56+radius*math.cos(i*math.pi/24),lane+radius*math.sin(i*math.pi/24),.023) for i in range(49)],.017)
for i in range(3):
    for s in (-1,1):pipe(honey if i==1 else gold,(4.56+s*.416,lane+.37-.253*i,.023),(4.56,lane+.157-.253*i,.023),.036)
# Fascia modules stop at the two-tile opening. Its moving leaf is shared with the shop.
door=plan['shop']
for left in (True,False):
    def wall(m,u,v,z,w,d,h):
        if left:box(m,v,u,z,d,w,h)
        else:box(m,u,v,z,w,d,h)
    for i in range(rows if left else cols):
        a=i+.5
        if left or not any(d['x']<=i<d['x']+d['span'] for d in (door,plan['lift'])):
            wall(navy,a,-.094,1.51,1,.195,3.02)
            wall(steel,a,.019,1.553,.963,.046,2.52)
            for z in (.226,2.79):wall(iron,a,.061,z,.994,.088,.123)
            for z in (.318,2.71):wall(brass,a,.075,z,.957,.059,.022)
            for j in range(6):wall(ink,i+.102+j*.158,.052,2.445,.061,.03,.279)
        wall(iron,a,-.037,3.025,1,.264,.193)
        wall(steel,a,-.035,3.124,.98,.257,.027)
        wall(ice,a,.107,3.048,.857,.028,.024)
for x,y in [(0,0),(cols,0),(0,rows)]:
    box(iron,x,y,1.53,.168,.168,3.08)
    for z in (.163,1.091,2.928):box(brass,x,y,z,.196,.196,.057)
# Enamel transit map on the short wall.
box(ink,.104,1,1.553,.139,1.71,1.91)
box(jade,.181,1,1.557,.038,1.63,1.819)
stamp(glow,'E A S T',.21,1,2.216,.268,True)
stamp(white,'東 口',.21,1,1.838,.293,True)
for j,m in enumerate((honey,ice,white)):
    z=.933+.215*j
    box(m,.215,1,z,.028,1.32,.035)
    for i in range(3):pipe(m,(.225,.552+i*.43,z),(.259,.552+i*.43,z),.059)
for x in (3.49,4.55,5.48):
    box(ink,x,.329,2.892,.93,.786,.148)
    box(honey,x,.685,2.821,.75,.071,.047)
for y in (.22,.283):box(brass,door['x']+1,y,.012,2,.032,.016)

lamp((2.1,1.05,3.61),96,2,(1,.313,.088),(1.6,.25,.49))
lamp((5,1.1,3.57),104,2,(.18,.79,1),(4.6,.5,.5))
lamp((1.36,2.13,3.22),64,1.5,(.063,.68,.97),(1.83,2.77,.16))
lamp((9.6,1.16,2.31),44,1.6,(.43,.27,1),(8,1,.24))
lamp((4,4.1,5.92),332,5,(.61,.71,1),(4,2,.44))
lamp((9,5.61,4),227,4,(1,.688,.36),(7,1,.43))
render_room(out,'lobby')
