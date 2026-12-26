"""Blender 4.5 -b -P tools/receiving_finish.py. Same projection as the warehouse."""
import sys
import json
import bpy
import math
import random
from pathlib import Path

rng = random.Random(10)
out = Path.cwd() / 'art/shift'
sys.path.insert(0,str(Path(__file__).resolve().parent))
from warehouse_assets import floor_tiles, panel_mount, railing
from shift_scene import (
    sc, assets, render_room, box, pipe, lamp, stamp, cord, obj, blue, brass, cream, floors,
    glow, gold, ink, iron, mint, navy, orange, paper, sign, silver, steel, teal,
    timber, warm, white,
)
# World-space edges include the non-walkable cabinet row of the vault.
plan=json.loads(Path('src/entities/shift/model/architecture.json').read_text())
bay=plan['rooms']['bay']
origin=plan['receivingOrigin']
warehouse=plan['warehouse']
join=warehouse['vaultRight']-origin['x']
back=warehouse['serviceBack']-origin['y']
front=warehouse['hallBack']-origin['y']
assert back < warehouse['vaultBack'] - origin['y'] < front
# The shared doorway crosses the recessed desk on the warehouse side.
door=plan['portal']['x']-origin['x']
box(navy,door,front+.5,-.17,1.14,1,.31)
for i in range(6):
    box(steel,door,front+.084+i/6,-.012,1.04,.156,.024)
for x in [door-.55,door+.55]:
    box(ink,x,front+.5,.065,.09,1,.13)
    box(gold,x,front+.5,.137,.074,1,.014)
# The two projecting docks flank the tower's service core.
for x,y in floor_tiles(bay):
    box(ink,x,y,-.16,1,1,.22,0)
    box(rng.choice(floors),x,y,-.041,.992,.992,.082,.009)
    for t in [-1,1]:
        box(steel,x+.414*t,y+.444*t,.002,.081,.017,.004,0)
    for _ in range(7):
        box(rng.choice([steel,*floors]),x+rng.uniform(-.35,.35),y+rng.uniform(-.37,.37),.002,
            rng.uniform(.03,.24),.009,.002,0,rng.uniform(-.35,.35))
# Thin cutaway edge, continuous with the existing door sill.
for side in range(2):
    def face(m,u,v,z,w,d,h,b=.012):
        return box(m,v,u,z,d,w,h,b) if side else box(m,u,v,z,w,d,h,b)
    def tube(m,a,b,v,z,r):
        return pipe(m,(v,a,z) if side else (a,v,z),(v,b,z) if side else (b,v,z),r)
    for i in range(1,7):
        face(navy,i,6.5,-.136,1,.09,.28)
        face(steel,i,6.55,-.05,1,.024,.044)
    # Thick insulated panels, roof service duct and transverse conduits.
    # Front cutaway follows the stepped shared wall, not the walkable outline.
    for i in [-2,-1,0]:
        edge=4.5 if side else back if i<join else front
        face(navy,i,edge+.02,-.136,.999,.17,.28)
        face(steel,i,edge+.12,-.05,.97,.04,.05)
        face(navy,i,edge,.047,.99,.15,.15)
        face(steel,i,edge+.01,.144,.99,.16,.053)
    def wall(start,end,edge):
        width=end-start+1
        mid=(start+end)/2
        face(ink,mid,edge-.28,1.75,width+.11,.41,3.7)
        for i in range(start,end+1):
            face(blue,i,edge-.103,1.76,.986,.1,3.47)
            face(teal,i,edge-.035,.52,.96,.08,1.02)
            face(navy,i,edge+.015,.12,.98,.08,.23)
            for j in range(4):
                face(steel,i-.38+.25*j,edge-.034,2.1,.035,.035,2.09,0)
            cap=warehouse['vaultCap'] if side and start==1 else warehouse['hallCap']
            face(navy,i,edge-.266,cap-.12,.99,.59,.24)
        for u in [start-.43,end+.43]:
            face(navy,u,edge,1.81,.16,.22,3.57)
            for z in [.26,1.02,3.21]:
                face(silver,u,edge+.1,z,.16,.05,.058)
        face(steel,mid,edge+.03,3.48,width,.16,.13)
        face(orange,mid,edge+.12,3.5,width,.04,.045)
        for z in [3.15,3.31]:
            tube(silver,start-.42,end+.42,edge+.07,z,.043)
            for u in [start,mid,end]:
                tube(ink,u-.043,u+.043,edge+.07,z,.068)
        face(ink,mid,edge+.07,1.07,width,.09,.075)
    wall(1,3 if side else 4,-2.5)
    wall(-2,0,.5)
    # Low insulated sill on the camera side of each wing.
    if side: continue
    face(navy,5.5,.46,.017,2,.19,.33)
    face(silver,5.5,.46,.19,2,.2,.04)
    for u in [4.67,5.5,6.32]:
        face(gold,u,.46,.217,.22,.21,.019)
def shift_parts(start,x,y):
    for part in list(sc.collection.objects)[start:]:
        part.location.x+=x
        part.location.y-=y
shutter=len(sc.collection.objects)
# Receiving shutter with side runners, bumper and scanner heads.
box(ink,2,.52,1.44,2.76,.16,2.89)
for i in range(14):
    box(teal if i<4 else blue,2,.624,.12+.184*i,2.32,.077,.176)
    box(steel,2,.668,.17+.184*i,2.31,.014,.026,0)
for x in [.79,3.21]:
    box(navy,x,.65,1.46,.17,.19,2.92)
    box(silver,x,.755,1.27,.038,.05,2.47)
    for z in [.24,.46,.68,.9]:
        box(gold,x,.78,z,.134,.05,.11)
box(steel,2,.66,2.79,2.79,.31,.26)
box(glow,2,.828,2.77,2.19,.027,.063)
box(orange,2,.697,.25,2.34,.04,.16)
stamp(white,'INBOUND',2,.679,1.72,.295)
for i in range(9):
    pipe(silver,(1.02,.85+i*.11,.028),(2.98,.85+i*.11,.028),.043)
for x in [.96,3.04]:
    box(ink,x,1.29,.046,.09,1,.09)
shift_parts(shutter,0,-3)
# Waist-high sorting bed. Keep the cross aisle at y=1 open.
for x in [1.61,2.39]:
    for y in [-1.34,.33]:
        box(navy,x,y,.51,.114,.118,1.02)
        box(silver,x,y,.12,.17,.17,.18)
    box(steel,x,-.5,.51,.08,1.78,.09)
box(ink,2,-.5,1.01,.92,1.96,.14)
for i in range(16):
    pipe(silver,(1.59,-1.4+i*.12,1.1),(2.41,-1.4+i*.12,1.1),.052)
for x in [1.55,2.45]:
    box(gold,x,-.5,1.11,.066,2,.14)
    for i in range(7): box(ink,x,-1.34+i*.28,1.182,.07,.117,.009,0)
assets.carton(2,-.04,1.155,.77,.77,.71)
assets.stock(bay['stock'])
# The sorting counter stays below waist level along the open edge.
box(steel,5.52,.55,.42,1.79,.4,.82)
box(ink,5.52,.55,.87,1.89,.46,.09)
for x in [4.96,5.51,6.06]:
    box(teal,x,.766,.43,.514,.064,.68)
    box(silver,x,.806,.63,.24,.021,.047)
    for i in range(4): box(ink,x,.81,.21+.064*i,.32,.014,.025)
for i in range(6):
    box(paper,5,.56,.931+i*.023,.46,.33,.021,.004,rot=rng.uniform(-.12,.12))
x,y,z=panel_mount(bay,'belt')
box(ink,x,y-.1,z-.02,.79,.146,.49)
box(teal,x,y-.01,z-.02,.69,.038,.39)
for j in range(3): box(mint,x-.05,y+.015,z+.09-j*.094,.44-.081*j,.015,.037)
assets.extractor('bay', moving=True)
risers=len(sc.collection.objects)
for y,m in [(3.02,orange),(3.25,silver)]:
    pipe(m,(.59,y,.01),(.59,y,3.51),.066)
    for z in [.37,1.33,2.85]:
        pipe(navy,(.59,y,z-.05),(.59,y,z+.05),.091)
shift_parts(risers,-3,0)
# Keep the common bulkhead at the vault's height but cut it at floor
# level on the camera side, just like the adjoining warehouse curb.
cap=warehouse['returnCap']
cut=.18
for y in [4,5,6]:
    box(navy,join,y,-.04,.19,.995,.38)
    box(steel,join,y,cut-.035,.195,.985,.07)
    box(gold,join-.1,y,.08,.019,.78,.038)
# The valve is on the service stack. Its pressure line feeds the cross aisle.
x,y,z=panel_mount(bay,'purge')
box(ink,x-.195,y,z-.03,.18,.65,.59)
box(steel,x-.081,y,z-.03,.08,.61,.53)
box(orange,x-.029,y,z-.01,.04,.5,.34)
box(ink,x,y,z,.04,.31,.12)
stamp(white,'AIR',x-.025,y,z-.194,.118,True)
pipe(brass,(x-.125,y+.29,.04),(x-.125,y+.29,z-.15),.045)
jet=plan['steam']
step=(jet['to']-jet['from'])/5
x=jet['x']
for i in range(5):
    y=jet['from']+(i+.5)*step
    box(ink,x,y,.012,.16,step-.04,.024)
    for j in range(5): box(silver,x,y-.14+j*.07,.029,.16,.026,.012)
    for dx in [-.11,.11]: box(gold,x+dx,y,.016,.026,.24,.012)
vent=len(sc.collection.objects)
for i in range(2):
    box(ink,.36,1.25+1.5*i,3.71,.77,1.44,.15)
    for j in range(8):
        box(steel,.36,.69+1.5*i+.16*j,3.81,.59,.072,.062)
shift_parts(vent,-3,0)
# A single flush elbow closes the two top channels at the inside corner.
box(navy,.221,.221,warehouse['hallCap']-.121,.62,.62,.24)
box(steel,.221,.221,warehouse['hallCap']+.007,.45,.45,.026)
for dx in [-.15,.15]:
    for dy in [-.15,.15]:
        box(ink,.221+dx,.221+dy,warehouse['hallCap']+.025,.046,.046,.02)
# Cold service aisle. The illuminated grilles wrap the inside corner.
for side in range(2):
    def panel(m,u,v,z,w,d,h):
        return box(m,v,u,z,d,w,h) if side else box(m,u,v,z,w,d,h)
    panel(navy,-1,.54,1.87,2.74,.22,2.48)
    for i in range(3):
        u=-1.87+i*.87
        panel(teal,u,.68,1.88,.8,.091,2.21)
        panel(ink,u,.75,2.22,.66,.053,.86)
        for j in range(7): panel(steel,u,.79,1.89+.107*j,.61,.038,.045)
        panel(mint,u,.79,1.49,.34,.031,.061)
        panel(steel,u,.79,1.06,.53,.031,.19)
    panel(glow,-1,.78,3.02,2.46,.05,.037)
sign_start=len(sc.collection.objects)
box(ink,.818,-1,2.24,.17,2.72,1.24)
box(sign,.923,-1,2.24,.059,2.61,1.14)
stamp(white,'10',.964,-.36,2.24,.98,True)
stamp(white,'荷 受',.964,-1.62,2.39,.38,True)
stamp(white,'RECEIVING',.964,-1.62,1.99,.18,True)
box(warm,.952,-1,1.64,.06,2.52,.045)
for part in list(sc.collection.objects)[sign_start:]:
    part.location.z+=.32
# Corner post and glass-front key safe, clear of the parcel silhouette.
locker_start=len(sc.collection.objects)
box(navy,.739,.42,1.66,.25,.69,3.21)
box(steel,.868,.69,1.66,.046,.09,3.18)
box(ink,.818,.34,1.26,.24,1.0,1.18)
box(blue,.92,.34,1.26,.085,.89,1.04)
box(ink,.966,.34,1.26,.024,.74,.85)
for u in [-.075,.755]:
    box(steel,.981,u,1.26,.11,.08,.99)
    for z in [.84,1.68]: box(silver,1.04,u,z,.014,.042,.042)
for z in [.77,1.75]:
    box(navy,.993,.34,z,.15,.94,.096)
    box(silver,1.07,.34,z,.018,.76,.019)
box(brass,1.05,.04,.8,.025,.13,.04)
box(iron,.92,.34,1.87,.35,1.02,.114)
box(glow,1.054,.34,1.82,.038,.61,.022)
lamp((1.26,.4,1.77),3,.54,(.59,.84,1),(.98,.34,1.1))
shift_parts(locker_start,-.08,-.32)
# Back the safe with a solid plinth in the non-walkable corner.
box(navy,.85,.01,.34,.57,.92,.68)
box(steel,.86,.01,.685,.59,.95,.045)
for y in [-1.75,-1.49]:
    pipe(steel,(.84,y,.08),(.84,y,1.63),.045)
    for z in [.28,1.29]: pipe(navy,(.84,y,z),(.84,y,z+.12),.071)
box(orange,-1,.84,2.2,1.56,.071,.73)
stamp(white,'SVC',-1,.888,2.19,.47)
# Communications relay recessed into the service bank.
x,y,z=panel_mount(bay,'relay')
box(ink,x,y-.248,z+.06,.83,.21,.97)
box(steel,x,y-.125,z+.09,.73,.081,.83)
box(navy,x,y-.071,z+.10,.64,.04,.74)
stamp(white,'RF',x-.01,y-.036,z+.33,.16)
for u in [x-.19,x-.02,x+.15]:
    box(teal,u,y-.03,z-.01,.13,.082,.28)
    box(silver,u,y+.023,z-.13,.102,.03,.046)
for u in [x-.24,x+.23]:
    pipe(ink,(u,y-.18,.15),(u,y-.18,z-.35),.038)
# A recessed salvage compartment at the far end of the cage.
x,y,z=panel_mount(bay,'cache')
box(ink,x,y-.26,z+.1,.84,.19,1.04)
box(orange,x,y-.15,z+.1,.75,.065,.93)
box(navy,x,y-.09,z+.11,.6,.069,.78)
box(teal,x,y-.04,z+.12,.49,.038,.5)
stamp(white,'S-8',x,y+.004,z+.15,.18)
box(silver,x,y-.01,z-.22,.33,.083,.061)
# Tall returnable bins on a pallet; the two neighbouring aisles stay open.
for y in [2]:
    box(navy,-1,y,.13,.94,.98,.26)
    for n in range(2):
        z=.54+n*.62
        box(orange if n==1 else teal,-1,y,z,.87,.91,.56,.035)
        box(ink,-1,y,z+.25,.91,.97,.09)
        box(silver,-1,y,z+.31,.88,.94,.039)
        for dx in [-.31,.31]:
            box(navy,-1+dx,y,z,.046,.948,.57)
        box(paper,-.55,y,z,.021,.42,.18)
        box(paper,-1,y+.47,z,.36,.02,.16)
        for i in range(6): box(ink,-.528,y-.13+i*.046,z,.01,.019,.1,0)
# Parcel cage between the shutter and the back lane.
for y in [-1,0]:
    for dx in [-.42,.42]:
        for dy in [-.43,.43]:
            box(steel,3+dx,y+dy,.68-.32*y,.057,.063,1.36-.64*y)
    for n in range(2-y):
        z=.17+n*.64
        box(navy,3,y,z,.97,.96,.091)
        box(gold,3.484,y,z,.027,.93,.063)
        if (n,y)==(1,0):
            assets.crate(3,y,z+.05,.54)
        elif (n,y)==(2,-1):
            assets.carton(2.81,y,z+.05,.37,.8,.5,1)
            assets.carton(3.2,y,z+.05,.37,.8,.5,2)
        else:
            assets.carton(3,y,z+.05,.77,.82,.5,2 if (n+y)%2 else 0)
    # Open steel angle frame with visible carton seams and shipping slips.
    z=1.42-.64*y
    for dx in [-.43,.43]: box(iron,3+dx,y,z,.086,.98,.094)
    for dy in [-.44,.44]: box(iron,3,y+dy,z,.96,.078,.094)
    box(paper,3.21,y,z-.074,.177,.34,.012)
    box(orange,3.48,y,z,.024,.95,.055)
for i in range(4):
    for x in [-1.57,-.43,3.57,4.37]:
        if x<0 and i==3: continue
        box(gold,x,i+1 if x<0 else i-2,.006,.035,.84,.006,0)
for side in [-1,1]:
    for j in range(3):
        box(white,0+side*.116,2.74+.28*j,.01,.071,.31,.006,0,side*.96)
lamp((-1.42,2.4,5.9),172,2.1,(.32,.81,1),(-1,2,0))
lamp((2,-1.24,5.8),128,2,(1,.57,.28),(2,-1,0))
lamp((4,-1,2.8),37,1.3,(1,.31,.08),(3,-1,1))
# Scuffed route paint and repeated wheel marks around the cage.
for i in range(1,7):
    for x in [4.67,6.28]:
        box(gold,x,i,.005,.046,.81,.006,0)
    for x in [5.06,5.9]:
        for _ in range(4):
            box(steel,x+rng.uniform(-.04,.04),i+rng.uniform(-.3,.3),.004,.016,rng.uniform(.15,.43),.003,0)
    if i<5:
        for y in [2.4,4.61]:
            box(gold,i,y,.004,.8,.046,.005,0)
for i in range(6):
    box(gold,1.59+.169*i,5.93,.006,.083,.32,.008,0,-.55)
for i in range(11):
    for y in [2.63,4.37]:
        box(gold,2.7+.16*i,y,.007,.068,.18,.009,0,-.46)
# Low steel sorting rack and its sealed freight.
rack_start = len(sc.collection.objects)
box(ink,3.5,3.5,.17,1.88,1.85,.29)
for z in [.31,.96]:
    box(steel,3.5,3.5,z,1.93,1.92,.132)
    box(orange,3.5,4.47,z,1.87,.036,.078)
    box(orange,4.47,3.5,z,.036,1.87,.078)
for x in [2.61,4.39]:
    for y in [2.61,4.39]:
        box(navy,x,y,.63,.115,.115,1.2)
        box(silver,x,y,1.21,.14,.14,.049)
for x in [3.09,3.91]:
    for y in [3.08,3.92]:
        box(teal if x<3.5 else blue,x,y,.64,.76,.76,.49)
        box(ink,x,y,.826,.78,.78,.068)
        for k in [-.24,.24]:
            box(steel,x+k,y,.62,.045,.78,.41)
            box(steel,x,y+k,.62,.78,.045,.41)
        box(paper,x,y+.392,.64,.31,.015,.17)
        box(paper,x+.392,y,.64,.015,.31,.17)
# Keep the roller bed visible behind the back edge at phone scale.
for part in list(sc.collection.objects)[rack_start:]:
    part.location.z *= .65
    part.scale.z *= .65
for x,y,w,d,h in [(4.02,3.11,.63,.66,.23),(3.19,3.91,.79,.69,.38),(4.03,3.91,.67,.67,.29)]:
    assets.carton(x,y,.67,w,d,h)
# Include the rail in both the beauty and depth passes so its far end
# disappears behind the tall rack at the junction.
railing(bay['rail'],box,navy,gold)
# Front row blocks sight while the roller bed and aisles stay clear.
for x in [2.61,4.39]:
    for y in [3.52,4.39]:
        box(navy,x,y,1.52,.092,.092,2.1)
        box(gold,x,y,2.51,.1,.1,.075)
for z in [1.19,1.87,2.54]:
    box(steel,3.5,3.96,z,1.94,.97,.09)
    box(orange,3.5,4.45,z,1.95,.04,.078)
    box(orange,4.47,3.96,z,.04,.98,.078)
for x in [3.1,3.9]:
    for z in [1.53,2.21]:
        if z>2 and x<3.5:
            assets.carton(x,3.96,z-.28,.75,.77,.56,2)
        else:
            box(teal if z<2 else blue,x,3.96,z,.75,.77,.56)
            for dx in [-.31,.31]:
                box(iron,x+dx,4.36,z,.061,.041,.56)
                box(silver,x+dx,4.39,z+.14,.077,.034,.08)
                box(iron,x+.39,3.96+dx,z,.041,.061,.56)
            for j in range(5): box(ink,x+.406,3.87+.04*j,z,.02,.018,.1)

        if z<2 or x>3.5: box(ink,x,3.96,z+.21,.77,.79,.06)
        box(paper,x,4.35,z,.29,.02,.17)
        box(paper,x+.39,3.96,z,.02,.25,.16)
        for i in range(5):
            box(ink,x-.09+.042*i,4.37,z,.018,.01,.095,0)
# Passing wheels leave tracks along the exposed utility aisle.
for i in range(15):
    for x in [5.06,5.92]:
        box(steel,x,1.14+.32*i,.008,.033,.15,.003,0)
for i in range(8):
    box(gold,5.03+.16*i,1.43,.012,.077,.29,.009,0,-.55)
for x in [4.94,5.16]:
    pipe(silver,(x,.76,.98),(x,.76,1.26),.035)
box(ink,5.72,.63,1.48,1.31,.11,.12)
box(warm,5.72,.7,1.48,1.16,.037,.036)
stamp(white,'LIFT',5.51,.816,.39,.164)
# Split the slab into traffic lanes, drain channels and bolted access plates.
for x,y in [(5.2,2.2),(1,5.63),(3.1,1.94),(.16,2.17),(5.27,5.3)]:
    box(iron,x,y,.012,.76,.29,.02)
    for j in range(10): box(ink,x-.312+j*.069,y,.024,.038,.206,.014)
for x,y,label in [(3.72,5.56,'D - 10'),(5.36,3.97,'IN'),(1.46,2.07,'B2')]:
    f=bpy.data.curves.new('Bay stencil','FONT')
    f.body,f.size,f.align_x=label,.303,'CENTER'
    obj(f,cream,(x,y,.019))
    for dx in [-.59,.59]: box(cream,x+dx,y-.096,.019,.038,.285,.006)
for i in range(12):
    box(cream,4.98,1.41+.38*i,.012,.033,.24,.008)
    box(iron,5.74+rng.uniform(-.031,.031),1.41+.38*i,.014,.039,.26,.004,.001,.076)
for x,y in [(5,5),(2,5),(3,2),(4,6),(1,3),(6,2),(0,3)]:
    for dx in [-.39,.39]:
        box(steel,x+dx,y-.416,.006,.097,.097,.012)
        pipe(ink,(x+dx,y-.416,.014),(x+dx,y-.416,.024),.028,8)
# A belted stack of slatted freight on the high rack.
for j in range(5):
    box(timber,3.07+.179*j,3.96,2.62,.164,.88,.064)
for dx in [-.27,.27]:
    box(iron,3.43+dx,3.96,2.657,.043,.89,.018)
    box(silver,3.43+dx,4.24,2.671,.08,.096,.018)
box(paper,3.45,3.84,2.664,.23,.35,.01,.002,.1)
for j in range(5): box(ink,3.44,3.73+.023*j,2.674,.14,.012,.005,0,.1)
# Cable drops, compression fittings and a radiator on the service side.
for j in range(3):
    x=-1.98+.11*j
    pipe(brass if j==1 else iron,(x,.889,.12),(x,.889,3.25),.044)
    for z in [.71,1.83,2.8]: pipe(silver,(x,.889,z),(x,.889,z+.09),.056)
for y in [1.32,2.52]:
    pipe(silver,(-2.01,y,.08),(-2.01,y,1.08),.051)
for j in range(8):
    box(iron,-2.16,1.43+j*.14,.55,.31,.095,.85)
for k in range(2):
    conduit=bpy.data.curves.new('Hose','CURVE')
    conduit.dimensions='3D'
    conduit.bevel_depth=.026
    conduit.bevel_resolution=3
    path=conduit.splines.new('BEZIER')
    path.bezier_points.add(3)
    for v,(x,y,z) in zip(path.bezier_points,[(.96,-2.26,3.3),(1,-1.62,3.09),(1,-.23,3.03),(.93,.39,3.39)]):
        v.co=(x,-y,z+k*.087)
        v.handle_left_type=v.handle_right_type='AUTO'
    obj(conduit,ink if k==0 else brass,(0,0,0))
# Orange tie-downs, handles and steel corners on the utility pallets.
for x,y in [(6,3),(6,4),(-2,3)]:
    for dx in [-.27,.27]:
        box(gold,x+dx,y,.841,.051,.92,.022)
        box(ink,x+dx,y+.464,.56,.085,.028,.14)
    for dy in [-.32,.32]: box(navy,x+.446,y+dy,.5,.045,.07,.61)
    box(ink,x+.449,y,.57,.036,.34,.134)
    box(silver,x+.478,y,.61,.039,.25,.036)
    for j in range(5): box(steel,x+.45,y-.115+.058*j,.33,.04,.028,.127)
# Recessed work lights and cable trunking along the top of the dock.
for x in [1.43,2.56,3.69]:
    box(ink,x,-2.61,3.78,1.04,.45,.096)
    for j in range(7): box(steel,x-.39+j*.13,-2.61,3.84,.064,.39,.042)
for y in [1.4,2.43]:
    box(ink,-2.57,y,3.72,.44,.96,.095)
    for j in range(6): box(steel,-2.57,y-.36+j*.14,3.78,.41,.057,.044)
for x in [2.94,3.65,4.36]:
    for y in [4.72,5.24,5.76]:
        box(gold,x,y,.011,.078,.31,.012,0,-.52)
for x in [1.54,2.46]:
    box(steel,x,5.59,.01,.063,.95,.017)
    for y in [5.26,5.6,5.94]: box(gold,x,y,.023,.074,.15,.016)
lamp((4.6,5.2,3.25),92,1.65,(1,.55,.24),(3.8,4,1.6))
lamp((6.4,2.2,2.35),36,1.35,(.38,.9,1),(5.6,1,.6))
lamp((.15,3.8,2.5),39,1.1,(1,.49,.18),(-.5,2.5,.9))
lamp((7.7,6.1,8.5),690,5,(.49,.72,1),(3,3,0))
lamp((1.5,1.4,5.9),100,2,(.51,.79,1),(1,3,1))
lamp((2,-1.96,2.59),34,1.4,(.52,.89,1),(2,-1.45,0))
lamp((1.45,-1,2.4),18,1.5,(1,.29,.09),(.8,-1,2))
lamp((-.94,3.8,2.93),85,1.6,(.49,.86,1),(-2.2,2,1.35))
lamp((2.6,7.7,2.75),174,2,(.17,.55,1),(1.1,4.5,0))
lamp((7,2.4,3.9),158,1.8,(1,.36,.15),(5.75,2,.8))

render_room(out,'receivingWatch')
