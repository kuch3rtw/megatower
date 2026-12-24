"""Run from the root with Blender 4.5 LTS -b -P tools/quarters.py."""
import sys
import random
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from shift_scene import *

rng = random.Random(17)
out = Path('art/home').resolve()
out.mkdir(exist_ok=True)
sc.render.resolution_x, sc.render.resolution_y = 1344,1200
cam.data.ortho_scale = 1344/(128*math.sqrt(2))
cam.location = Vector((2.5,-2,215/156.76734)) + direction*40
sc.cycles.samples = 18
sc.world.color = (.095,.145,.24)
slate = mat('Deck',(.082,.116,.156),.38,.43,grain=True)
tile = mat('Enamel',(.094,.16,.205),.28,.49)
pine = mat('Timber',(.37,.178,.072),.05,.44,grain=True)
linen = mat('Kraft',(.78,.66,.48),0,.86,grain=True)
quilt = mat('Kraft',(.045,.215,.247),0,.82,grain=True)
rust = mat('Kraft',(.62,.096,.026),0,.84,grain=True)
amber = mat('Tungsten',(1,.49,.12),0,.42,4)
aqua = mat('Screen',(.025,.68,1),.04,.28,2.4)
glass = mat('Midnight',(.007,.032,.069),.2,.19,.32)
red = mat('Signal',(.9,.021,.005),.1,.42,.8)
leaf = mat('Leaves',(.08,.31,.16),0,.56)

def can(m,x,y,z,r,h):
    pipe(m,(x,y,z),(x,y,z+h),r,32)

# A cutaway floor cassette with service covers on both visible faces.
box(ink,2.5,2,-.26,5,4,.43,.045)
for x in range(5):
    for y in range(4):
        box(slate,x+.5,y+.5,-.05,.994,.994,.1,.016)
        for i in (.07,.93):
            for j in (.07,.93):
                can(iron,x+i,y+j,0,.013,.003)
for left in (True,False):
    def front(m,x,y,z,w,d,h,b=.01):
        if left: box(m,x,4+y,z,w,d,h,b)
        else: box(m,5+y,x,z,d,w,h,b)
    for i in range(5 if left else 4):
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
    n = 4 if left else 5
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

# Built-in bunk. A continuous fabric surface curls over the outside edge.
box(timber,.66,1.7,.28,1.19,3.05,.49,.055)
for y in (.71,1.69,2.67):
    box(navy,1.253,y,.263,.062,.92,.35)
    box(teal,1.29,y,.263,.029,.84,.293)
    box(iron,1.316,y,.32,.024,.32,.074)
    box(silver,1.335,y,.322,.035,.24,.029)
box(pine,.68,1.71,.51,1.28,3.12,.105,.032)
box(linen,.68,1.71,.645,1.19,3,.24,.11)
for y,z,angle in [(.51,.835,.08),(.81,.827,-.07)]:
    o=box(linen,.67,y,z,.94,.46,.185,.09,angle)
    o.modifiers[0].segments=6
    o.rotation_euler.x=.16
for j in range(4):
    box(timber,.68,.148,.64+j*.132,1.25,.078,.115,.019)

def blanket(i,j):
    t=i/64
    a=max(0,(t-.82)/.18)*1.66
    y=1.05+2.18*j/80+.034*math.cos(t*9+j*.03)
    x=.08+1.36*min(t,.82)+.154*math.sin(a)
    z=.816+.018*math.sin(13*t+j*.16)+.01*math.sin(t*46+j*.072)+.018*math.cos(j*.33)
    return (x,-y,z-.29*(1-math.cos(a)))
mesh=bpy.data.meshes.new('Duvet')
mesh.from_pydata([blanket(i,j) for j in range(81) for i in range(65)],[],
    [(k,k+65,k+66,k+1) for j in range(80) for i in range(64) for k in [j*65+i]])
fabric=obj(mesh,quilt,(0,0,0))
mesh.materials.append(rust)
mesh.materials.append(cream)
for p in mesh.polygons:
    j=p.index//64
    p.use_smooth=True
    p.material_index=2 if j in (3,9,65,75) else 1 if 65<j<75 or j<3 else 0
fabric.modifiers.new('Hem','SOLIDIFY').thickness=.036
box(rust,.665,1.1,.855,1.19,.175,.094,.045,-.025)
# Floor mat, stitched border and a pair of slippers.
box(quilt,2.34,2.51,.018,1.65,2.24,.035,.015)
for x in (1.62,3.06):
    box(cream,x,2.51,.038,.014,2.12,.005)
for y in (1.51,1.55,3.47,3.51):box(cream,2.34,y,.038,1.53,.022,.005)
for x in (1.68,1.92):
    box(ink,x,3.22,.081,.19,.408,.079,.04)
    box(rust,x,3.17,.142,.186,.216,.087,.038)
    box(cream,x,3.22,.187,.178,.024,.007)

# Desk, shallow steel drawers, wired keyboard, field notes, tea and terminal.
box(pine,2.5,.51,.905,2.09,.92,.103,.025)
for x in (1.55,3.42):
    for y in (.16,.85): box(iron,x,y,.445,.087,.087,.89)
box(navy,3.09,.475,.456,.655,.76,.8,.034)
for z in (.21,.455,.7):
    box(blue,3.09,.869,z,.61,.039,.216)
    box(silver,3.09,.902,z,.255,.048,.03)
for i in range(6):
    box([rust,navy,cream,teal][i%4],1.61+i*.078,.39,1.136,.069,.29,.29+.022*i)
    box(paper,1.61+i*.078,.539,1.14,.043,.01,.093)
box(iron,2.67,.33,.978,.42,.266,.04)
box(steel,2.67,.29,1.14,.116,.092,.32)
box(ink,2.67,.288,1.39,.953,.126,.52,.034)
box(glass,2.67,.356,1.39,.895,.015,.46)
stamp(aqua,'K-17',2.45,.369,1.435,.14)
for i in range(6):
    box(aqua if i%3 else mint,2.889,.369,1.555-i*.048,.21+rng.random()*.114,.006,.012)
for x in range(11):box(mint,2.34+x*.022,.369,1.267,.012,.006,.051)
box(ink,2.65,.754,.978,.737,.242,.043)
for i in range(13):
    for j in range(4):box(steel if j else teal,2.32+i*.055,.67+j*.053,1.009,.048,.044,.023,.005)
cord(ink,[(2.66,.645,.977),(2.34,.545,.964),(2.35,.17,.965),(2.71,.122,1.26)],.009)
for i in range(3):box(paper,1.94,.729,.96+.01*i,.427,.309,.008,0,.09*i)
pipe(orange,(1.89,.776,1),(2.12,.652,1),.013)
can(cream,3.288,.725,.96,.092,.176)
can(timber,3.288,.725,1.135,.076,.003)
for a,b in [(1.115,1.102),(1.001,1.025)]:pipe(cream,(3.35,.725,a),(3.433,.725,b),.016)
pipe(cream,(3.433,.725,1.025),(3.433,.725,1.102),.016)

# Pegboard with a floor plan, pinned photos, taped receipts and route thread.
box(iron,2.54,.068,2.137,2.214,.095,1.104)
box(timber,2.54,.124,2.137,2.116,.038,1.018)
for i in range(23):
    for j in range(10):
        box(ink,1.55+i*.09,.145,1.73+j*.09,.01,.007,.01,0)
for i,(x,z,w,h) in enumerate([(1.78,2.24,.42,.54),(2.32,2.34,.51,.43),(2.94,2.29,.58,.536),(3.41,2.33,.23,.414),(2.04,1.896,.39,.322),(3.325,1.881,.38,.32)]):
    box(paper if i!=3 else gold,x,.16,z,w,.012,h,.003)
    if i in (0,4):
        box(glass,x,.171,z+.02,w*.86,.007,h*.74)
        for k in range(5):
            H=h*rng.uniform(.18,.58)
            box(steel,x+(k-2)*w*.15,.18,z-h*.27+H/2,.14*w,.008,H)
    elif i==2:
        for j in range(3):
            for k in range(3):
                box(orange if j==k else steel,x+(j-1)*.157,.171,z+(k-1)*.142,.13,.012,.115)
    else:
        for k in range(5):box(iron,x,.17,z+h*(.25-k*.121),w*rng.uniform(.38,.76),.008,.013)
    pipe(red,(x,.17,z+h*.42),(x,.213,z+h*.42),.023)
for a,b in [((1.78,2.46),(2.04,2.03)),((2.04,2.03),(2.32,2.52)),((2.32,2.52),(2.94,2.51)),((2.94,2.51),(3.325,2.012))]:
    pipe(red,(a[0],.204,a[1]),(b[0],.204,b[1]),.009)
box(iron,2.53,.237,2.675,1.957,.27,.078)
box(amber,2.53,.287,2.627,1.76,.115,.029)
lamp((2.54,.38,2.555),46,1.36,(1,.474,.161),(2.5,.01,1.445))

# Reinforced locker, radio, loose cables and a small paper lamp.
box(navy,4.432,.53,.564,.927,.871,1.088,.065)
box(teal,4.432,.965,.562,.82,.055,.89,.032)
box(iron,4.432,1,.563,.676,.025,.717)
box(steel,4.432,1.02,.566,.594,.024,.627)
stamp(white,'R / 07',4.432,1.039,.773,.096)
box(ink,4.433,1.047,.586,.464,.036,.158)
for i in range(4):box(mint if i==0 else silver,4.295+i*.09,1.07,.59,.049,.015,.048)
for i in range(4):box(ink,4.435,1.039,.324+i*.041,.42,.018,.016)
for x in (4.063,4.8):
    for z in (.219,.901):box(brass,x,1.011,z,.075,.069,.119)
for z in (.46,.56,.66,.76):box(iron,4.911,.52,z,.021,.55,.036)
box(orange,4.47,.24,1.948,.733,.033,1.031)
stamp(white,'夜',4.47,.264,2.134,.535)
stamp(white,'KOMACHI',4.47,.264,1.698,.125)
for x in (4.02,4.91):pipe(iron,(x,.146,1.04),(x,.146,2.71),.038)
can(iron,4.485,.57,1.104,.198,.056)
can(amber,4.485,.57,1.16,.154,.327)
for z in [1.16,1.255,1.35,1.445,1.49]:can(brass,4.485,.57,z,.16,.012)
can(iron,4.485,.57,1.493,.158,.036)
cord(ink,[(4.46,.494,1.12),(4.113,.572,1.114),(3.841,.369,.84),(3.782,.388,.095),(3.847,.7,.038),(3.232,.68,.04)],.017)
lamp((4.48,.823,1.43),21,.45,(1,.29,.067),(4.11,1.49,.62))
lamp((4.48,.379,1.53),14,.42,(1,.34,.086),(4.45,.09,2.11))
lamp((.415,1.86,2.11),69,1.65,(.093,.568,1),(1.88,1.61,.3))
lamp((2.72,.637,1.387),6,.53,(.04,.6,1),(2.79,1.035,.85))
lamp((2.9,3.31,5.63),235,4,(1,.744,.528),(2,2,.42))
lamp((6.3,4.52,2.82),157,3,(.35,.68,1),(2.31,1,.6))
lamp((5.38,2.94,1.69),79,1.37,(1,.335,.106),(3.08,2.11,.16))
sc.render.filepath=str(out/'quarters.webp')
bpy.ops.render.render(write_still=True)
