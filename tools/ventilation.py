"""Blender 4.5 -b -P tools/ventilation.py. Bake the complete B1 air duct."""
from math import cos, sin, pi, tau, sqrt
from mathutils import Vector
from pathlib import Path
import sys
import json
import bpy
sys.path.insert(0,str(Path(__file__).resolve().parent))
from shift_scene import (
    sc, cam, direction, box, pipe, lamp, stamp, cord, mat, obj, render_room,
    mint, blue, white, sign, steel, brass, ink, orange, gold, iron, navy, silver, glow,
)

out=Path('art/shift').resolve()
plan=json.loads(Path('src/entities/shift/model/architecture.json').read_text())
duct=plan['duct']
bay=tuple(duct['bay'][k]+plan['receivingOrigin'][k] for k in 'xy')
bx,by=(duct['bend'][k] for k in 'xy')
sx,sy=(duct['warehouse'][k] for k in 'xy')
depth=duct['depth']
X,Y,Z=(duct['panel'][k] for k in 'xyz')
alum=mat('Aluminium',(.36,.456,.50),.68,.37,grain=True)
alloy=mat('Aluminium',(.167,.248,.291),.64,.35,grain=True)
lining=mat('Enamel',(.18,.28,.308),.46,.39)
rubber=mat('Rubber',(.007,.012,.02),.04,.68)
cyan=mat('Cold wash',(.42,.93,1),.05,.32,4)
light=mat('Tungsten',(1,.46,.115),.04,.38,5)
dark=mat('Burnished',(.047,.085,.118),.67,.37,grain=True)

# Sweep the rolled cross-section round the same centreline as the walk.
# -u is the intact back of the duct, +u is the low cutaway edge.
R=duct['bend']['radius']
a=sy-(by+R)
b=a+R*pi/2
end=b+5.88-(bx+R)
def first_bend(s,u,z):
    if s<a: return (sx+u,sy-s,z)
    if s>b: return (bx+R+s-b,by+u,z)
    t=(s-a)/R
    return (bx+R-(R-u)*cos(t),by+R-(R-u)*sin(t),z)

at=first_bend
knots=[a+(b-a)*i/36 for i in range(37)]

def solid(m,sections):
    size=len(sections[0])
    verts=[(x,-y,z) for section in sections for x,y,z in section]
    faces=[]
    for j in range(len(sections)-1):
        for i in range(size):
            f=j*size+i
            n=j*size+(i+1)%size
            faces.append((f,n,n+size,f+size))
    faces.extend([tuple(reversed(range(size))),tuple(range(len(verts)-size,len(verts)))])
    mesh=bpy.data.meshes.new('Folded sheet')
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    return obj(mesh,m,(0,0,0))

def sweep(m,l,r,profile):
    cuts=[l]+[d for d in knots if l<d<r]+[r]
    return solid(m,[[at(s,u,z) for u,z in profile] for s in cuts])
def strip(m,l,r,u,v,z,h):
    return sweep(m,l,r,[(u,z),(v,z),(v,z+h),(u,z+h)])
def line(m,l,r,u,z,rad):
    if r<=a or l>=b: return pipe(m,at(l,u,z),at(r,u,z),rad)
    cord(m,[at(l+(r-l)*i/24,u,z) for i in range(25)],rad)
def fastener(s,u,z,r=.026):
    pipe(iron,at(s,u,z),at(s,u,z+.022),r,6)
    pipe(silver,at(s,u,z+.022),at(s,u,z+.028),r*.68,6)

# Galvanised shell with sloping haunches, rolled lip and acoustic insulation.
start=-.84
sweep(dark,start,end,[(-1.184,2.01),(-1.184,.013),(-.85,-.37),(.84,-.37),
                       (1.163,-.052),(1.163,.09),(.87,.09),(.66,-.08),(-.7,-.08),
                       (-1.023,.21),(-1.023,1.82),(-.79,2.06),(-.79,2.22),(-1.04,2.22)])
strip(ink,start,end,-.894,.906,-.128,.104)
joins=[start,.87,2.53,a+(b-a)*.335,a+(b-a)*.665,b,b+1.53,end]
for i,(l,r) in enumerate(zip(joins,joins[1:])):
    # Differently angled facets catch the two pools of light around the bend.
    sweep(alum if i%3 else lining,l,r,[(-1.05,.15),(-.725,-.019),(.718,-.019),
        (.954,.088),(.951,.131),(.69,0),(-.7,0),(-.989,.239),(-.989,1.71),
        (-.732,1.981),(-.732,2.019),(-1.062,1.742)])
    strip(steel,l,r,-.704,.698,-.08,.08)
    strip(alloy,l+.016,r-.016,-.631,.629,0,.009)
    for u in [-.537,-.48,.481,.537]:
        strip(dark,l+.019,r-.019,u,u+.019,.01,.004)
    for j in range(2):
        for s in [l+.085,r-.085]: fastener(s,[-.59,.59][j],.011,.019)
    strip(iron,l,r,.914,1.162,.082,.046)
    strip(alum,l+.008,r-.008,.913,1.17,.126,.041)
    strip(orange,l+.003,r-.003,1.161,1.18,.05,.058)
    strip(steel,l,r,-1.19,-.723,2.015,.145)
    strip(alum,l+.008,r-.008,-1.136,-.745,2.157,.035)
    strip(ink,l,r,-.753,-.725,2.045,.055)
    for s in [l+.128,r-.128]:
        for u,z in [(-.824,2.19),(1.046,.164)]: fastener(s,u,z)
    if i in (0,1,2,5,7):
        line(iron,l+.11,r-.11,-.974,.25,.034)

# Pressure flanges wrap the bottom, back and both cut edges.
for s in joins:
    for m,width,t in [(rubber,.098,0),(steel,.063,.029)]:
        sweep(m,s-width,s+width,[(-1.255-t,1.883),(-1.255-t,-.13),(-.886,-.46-t),
          (.9,-.46-t),(1.245+t,-.127),(1.245+t,.21),(.874,.21),(.874,.073),
          (1.059,.024),(.761,-.191),(-.78,-.191),(-1.077,.083),(-1.077,1.883)])
    strip(iron,s-.068,s+.068,-.992,-.918,.22,1.56)
    strip(silver,s-.036,s+.036,-.921,-.893,.22,1.58)
    strip(navy,s-.105,s+.105,-1.24,-.646,1.926,.322)
    strip(steel,s-.087,s+.087,-1.23,-.654,2.249,.04)
    for u,z in [(-1.1,2.29),(-.794,2.29),(.972,.211),(1.14,.211)]: fastener(s,u,z,.036)
    for z in [.38,1.44]: pipe(iron,at(s,-.898,z),at(s,-.865,z),.044,6)
    strip(steel,s-.035,s+.035,-.712,.7,.012,.025)
# Duct straps, inspection tabs and baffles on the exposed skin.
for l,r in [(1.02,2.406),(b+.123,b+1.406),(b+1.68,end-.151)]:
    strip(ink,l,r,.824,.949,-.309,.065)
    strip(steel,l+.06,r-.06,.925,1.004,-.283,.034)
    for d in [l+.113,r-.113]: strip(iron,d-.038,d+.038,.822,1.162,-.289,.321)
for s in [1.32,1.52,1.72,b+.21,b+.41,b+.61]:
    strip(white,s,s+.064,.55,.611,.018,.008)
for s in [1.11,2.219,b+.355,b+2.227]:
    strip(ink,s-.128,s+.128,1.153,1.21,.003,.114)
    strip(light,s-.078,s+.078,1.208,1.214,.034,.044)
# Cooler stretch between the hatch and the bend. Recessed louvres and stencils.
for j in range(13):
    y=4.75+j*.089
    box(iron,1.056,y,1.039,.094,.069,1.076)
    box(alloy,1.125,y,1.022,.114,.047,1.035,.007,.28)
for z in [.481,1.581]:
    box(dark,1.12,5.29,z,.16,1.216,.107)
    box(silver,1.204,5.29,z,.016,1.204,.023)
box(cyan,1.217,5.29,1.528,.014,.915,.033)
for j,m in enumerate([iron,orange]):
    line(m,.91,b+.33,-.937,1.773+j*.084,.036)
for s in [1.283,2.18,a+.34,a+.76,b-.37,b+.21]:
    strip(dark,s-.035,s+.035,-1.027,-.854,1.711,.201)
# Fan throat at the outside radius. The rotor and cage are drawn at run time.
mid=(a+b)/2
hub=at(mid,-.715,.984)
for u,v,r,m in [(-1.106,-.811,.879,dark),(-.82,-.734,.825,steel),(-.737,-.702,.752,ink)]:
    pipe(m,at(mid,u,.984),at(mid,v,.984),r,64)
for j in range(16):
    angle=tau*j/16
    x,y,z=hub
    p=x+.558*cos(angle),y-.558*cos(angle),z+.79*sin(angle)
    pipe(brass,(p[0]-.038,p[1]-.038,p[2]),p,.025,6)

# A continuous vertical return, sectioned on the camera side like the
# horizontal runs. Both grab rails and every rung remain inside the opening.
def riser(x,y,label):
    def shell(m,z,h,t):
        path=[(-.9-t,.81),(-.9-t,-.56),(-.62,-.84-t),(.58,-.84-t),
              (.58,-.69),(-.54,-.69),(-.75,-.49),(-.75,.81)]
        solid(m,[[(x+u,y+v,k) for u,v in path] for k in (z,z+h)])
    base=2.16 if label=='09' else .05
    shell(alloy,base,depth-base-.03,.05)
    for z in [2.095,depth-.21]:
        shell(navy,z,.189,.16)
        shell(alum,z+.119,.068,.19)
        shell(orange,z+.055,.032,.17)
    box(dark,x-.683,y,2.14,.136,1.142,4.2)
    for side in (-1,1):
        v=y+side*.421
        box(gold,x-.414,v,2.146,.092,.098,4.2,.022)
        for j in range(5): box(iron,x-.533,v,.267+j*.934,.283,.132,.069)
        box(silver,x-.641,y+.547*side,2.18,.081,.071,4.17)
    for j in range(14):
        z=.159+j*depth/14
        pipe(silver,(x-.41,y-.4,z),(x-.41,y+.4,z),.045)
        pipe(dark,(x-.41,y-.19,z),(x-.41,y+.19,z),.049)
    # Recessed equipment bay on the intact cheek, clear of the landing.
    box(navy,x+.073,y-.665,3.126,.925,.114,1.745,.042)
    box(orange,x+.073,y-.587,3.483,.842,.067,.731,.024)
    stamp(white,label,x+.073,y-.546,3.53,.459)
    stamp(white,'EXTRACT',x+.073,y-.546,3.247,.118)
    for j in range(7): box(steel,x+.073,y-.586,2.43+j*.092,.748,.073,.043)
    box(light,x+.074,y-.544,3.94,.634,.045,.044)
    for u,v in [(-.837,.787),(.547,-.763)]:
        z0=base if u>0 else 0
        box(steel,x+u,y+v,(depth+z0)/2,.161,.148,depth-z0,.024)
        box(silver,x+u+.062,y+v+.066,(depth+z0)/2,.056,.049,depth-z0-.092)
    lip=y+(.852 if label=='09' else -.852)
    box(steel,x,lip,.032,2.19,.093,.173)
    for i in range(8): box(gold,x-.866+i*.242,lip,.124,.121,.072,.013,0,.24)
    lamp((x+.4,y+.2,3.57),19,.92,(1,.56,.27),(x-.6,y,2.56))

riser(sx,sy,'09')
riser(*bay,'10')
# K-17 feed junction integrated into the folded wall, with a hinged lid,
# two conduit entries and a recessed insulated terminal block.
box(iron,X,Y-.247,Z,1.381,.278,1.336,.068)
box(orange,X,Y-.123,Z,1.314,.217,1.288,.057)
box(dark,X,Y-.014,Z-.066,1.102,.08,.891)
box(ink,X,Y+.025,Z-.066,.979,.025,.79)
for j in range(9): box(steel,X-.39+j*.095,Y+.039,Z-.062,.019,.016,.681)
for side in [-1,1]:
    box(silver,X+side*.573,Y+.008,Z,.038,.058,1.004)
    for v in [-.516,.514]:
        pipe(iron,(X+side*.567,Y,Z+v),(X+side*.567,Y+.054,Z+v),.036,6)
    z=Z-.062+side*.324
    box(alloy,X,Y+.062,z,.884,.091,.143)
    for u in [-.261,0,.261]:
        pipe(brass,(X+u,Y+.085,z),(X+u,Y+.145,z),.082,6)
        pipe(ink,(X+u,Y+.146,z),(X+u,Y+.158,z),.048,8)
box(sign,X,Y+.003,Z+.477,.964,.079,.263)
stamp(white,'K-17',X-.077,Y+.051,Z+.486,.259)
for u in [-.388,-.194,.194,.388]:
    pipe(iron,(X+u,Y-.187,.209),(X+u,Y-.187,Z-.581),.061)
for i,m in enumerate([iron,orange]):
    cord(m,[(3.311,2.091,1.786+i*.096),(3.779,2.211,1.653+i*.094),
            (4.442,2.166,1.85+i*.061),(4.847,2.134,1.53)],.041)
# Folded cover parked beside the housing.
box(orange,5.403,2.422,.934,.425,.078,.953,.023,-.318)
for z in [.63,1.239]: pipe(silver,(5.185,2.406,z),(5.185,2.406,z+.153),.052)
for i in range(6): box(dark,5.407,2.472,.687+i*.089,.29,.031,.042,.006,-.318)
# Raised seams and scuffed inspection stamps in the folded sheet.
for s in [1.91,2.036,b+.178,b+.304]:
    strip(steel,s,s+.045,-.452,.454,.012,.014)
for i in range(3):
    for side in [-1,1]:
        box(white,2+side*.144,5.833-i*.161,.023,.34,.041,.009,0,-side*.41)
for u in [-.356,.356]:
    for j in range(7):
        strip(steel,a+.119+.067*j,a+.148+.067*j,u,u+.063,.017,.007)
for u in [-1,1]:
    pipe(iron,(1.187,4.677+u*.098,.52),(1.187,4.677+u*.098,1.475),.02)
box(navy,1.171,4.54,1.085,.103,.288,.604)
stamp(white,'A',1.227,4.54,1.194,.197,True)
stamp(white,'17',1.227,4.54,.975,.17,True)
box(iron,3.664,2.052,1.066,.385,.066,.718)
for j in range(6): box(alum,3.665,2.093,.803+j*.099,.286,.043,.039)
for j in range(4):
    pipe(silver,(3.315-j*.087,2.782,.003),(3.315-j*.087,2.782,.014),.018,6)
lamp((5.6,7.5,8),547,5,(.63,.8,1),(3,4,0))
lamp((1.7,5.312,1.555),15,1.2,(.18,.88,1),(1.926,5,0))
lamp((3,4.4,3.81),62,2,(.28,.65,.96),(1.5,2.71,1))
lamp((2.2,6.937,2.018),13,.87,(1,.47,.16),(1.6,6.9,.56))
lamp((4.7,3.318,2.24),39,1.03,(1,.48,.21),(4.7,2.38,.67))
lamp((4.84,8.48,4.77),141,2,(.51,.79,1),(2,7,2.3))
lamp((6.41,3.5,2.19),44,2,(.38,.65,1),(5.48,3,.3))
screen = mat('Phosphor',(.007,.088,.104),.1,.24,.68)
red = mat('Handwheel',(.81,.057,.015),.35,.24,.17)
def device(x,y,kind):
    # All panels face +X. Keep the centre of the adjacent cell walkable.
    X = x-.96
    def plate(m,d,u,z,t,w,h,b=.012):
        return box(m,X+d,y+u,z,t,w,h,b)
    def shaft(m,a,b,u,z,r,n=18):
        pipe(m,(X+a,y+u,z),(X+b,y+u,z),r,n)
    def text(s,d,z,size):
        stamp(white,s,X+d,y,z,size,True)
    if kind=='valve':
        for u in (-.277,.277):
            pipe(brass,(X+.14,y+u,.08),(X+.14,y+u,.883),.094)
            for z in (.177,.71): pipe(steel,(X+.14,y+u,z),(X+.14,y+u,z+.102),.126)
        pipe(steel,(X+.161,y-.456,.48),(X+.161,y+.456,.48),.143)
        shaft(iron,.16,.29,0,.48,.237)
        shaft(brass,.29,.376,0,.48,.118,6)
        for j in range(5):
            a=tau*j/5
            pipe(red,(X+.368,y,.48),(X+.368,y+.333*cos(a),.48+.333*sin(a)),.029)
        pts=[(X+.374,y+.321*cos(tau*j/24),.48+.321*sin(tau*j/24)) for j in range(25)]
        cord(red,pts,.052)
        shaft(silver,.36,.443,0,.48,.081,6)
        # Pressure gauge on the return line.
        shaft(iron,.2,.29,-.29,.819,.136)
        shaft(white,.29,.301,-.29,.819,.11)
        pipe(ink,(X+.31,y-.29,.818),(X+.31,y-.34,.876),.011)
    elif kind=='tools':
        plate(ink,.079,0,.59,.117,.83,.979)
        plate(orange,.137,0,.925,.15,.917,.55,.033)
        plate(iron,.212,0,.873,.035,.76,.378)
        for u,k in [(-.242,.997),(-.084,.928),(.078,1.011)]:
            plate(silver,.245,u,k-.175,.032,.05,.334)
            shaft(silver,.226,.261,u,k,.07,6)
            shaft(ink,.261,.265,u,k+.017,.04,6)
        plate(orange,.23,0,.433,.445,.936,.465,.035)
        for z in (.327,.519):
            plate(sign,.457,0,z,.037,.811,.16)
            plate(ink,.482,0,z,.032,.426,.064)
            plate(silver,.499,0,z+.022,.011,.401,.022)
        plate(iron,.244,0,.684,.467,.978,.044)
        for u in (-.355,.355): plate(steel,.411,u,.636,.146,.094,.135)
        plate(blue,.115,0,1.36,.137,.865,.22)
        text('TOOLS',.193,1.36,.153)
    elif kind=='monitor':
        plate(navy,.112,0,.944,.243,.921,.88,.054)
        plate(silver,.228,0,.979,.103,.872,.716,.036)
        plate(ink,.269,0,.979,.086,.807,.654,.024)
        plate(screen,.313,0,.98,.014,.728,.535)
        plate(steel,.278,0,.488,.511,.937,.119)
        plate(ink,.318,0,.562,.28,.703,.046)
        for i in range(6):
            plate(mint if i==0 else silver,.328,-.27+i*.107,.598,.117,.071,.029)
        for u in [-.31,.27]:
            cord(iron,[(X+.352,y+u,.44),(X+.39,y+u,.239),(X+.11,y+u*.44,.114)],.029)
        plate(orange,.109,0,1.494,.148,.895,.196)
        text('CCTV',.187,1.494,.161)

# Each run is split at the mouths of adjacent runs. Leave the folded
# back or rim out there, so the floor and its depth buffer stay continuous.
def run(project,breaks,open_back=(),open_front=(),curved=False):
    global at,knots
    at=project
    knots=[breaks[-1]*i/32 for i in range(33)] if curved else []
    for i,(l,r) in enumerate(zip(breaks,breaks[1:])):
        strip(dark,l,r,-.94,.94,-.36,.349)
        strip(alloy,l+.01,r-.01,-.93,.93,-.016,.025)
        for u in (-.544,-.49,.47,.525):
            strip(steel,l+.06,r-.06,u,u+.019,.01,.004)
        for d in (l+.112,r-.112):
            for u in (-.612,.612): fastener(d,u,.014,.021)
        strip(steel,l,l+.042,-.729,.729,.012,.014)
        if i not in open_back:
            sweep(alum if i%3 else lining,l,r,[(-1.161,-.13),(-.74,-.35),(-.684,0),
                (-.98,.239),(-.98,1.695),(-.735,1.989),(-.735,2.102),(-1.161,2.102)])
            strip(navy,l,r,-1.185,-.709,2.013,.152)
            strip(alum,l+.01,r-.01,-1.143,-.741,2.161,.036)
            for u,z,m in [(-.966,.242,steel),(-.954,1.727,iron),(-.924,1.815,orange)]:
                strip(m,l,r,u-.039,u+.034,z,.061)
            for d in (l+.058,r-.058):
                strip(steel,d-.048,d+.048,-1.188,-.89,.12,1.898)
                strip(navy,d-.074,d+.074,-1.237,-.66,1.948,.303)
                strip(alum,d-.061,d+.061,-1.19,-.681,2.251,.036)
                for u in (-.81,-1.076): fastener(d,u,2.291)
            if i%2==0:
                strip(ink,l+.167,r-.167,-.98,-.84,1.503,.136)
                strip(cyan,l+.23,r-.23,-.852,-.827,1.543,.048)
        if i not in open_front:
            sweep(steel,l,r,[(.75,-.36),(1.159,-.065),(1.159,.139),(.928,.139),(.698,0)])
            strip(orange,l,r,1.156,1.176,.05,.058)
            strip(alum,l+.016,r-.016,.918,1.17,.126,.041)
            strip(ink,l+.104,r-.104,.929,.986,-.243,.052)
            for d in (l+.066,r-.066):
                strip(navy,d-.065,d+.065,.887,1.229,-.118,.334)
                fastener(d,1.054,.211,.032)
            if i%2:
                mid=(l+r)/2
                strip(ink,mid-.143,mid+.143,1.15,1.21,.002,.121)
                strip(light,mid-.08,mid+.08,1.208,1.215,.041,.046)

radius=duct['returnBend']['radius']
arc=radius*pi/2
run(lambda d,u,z:(5.88+(radius+u)*sin(d/radius),1.88+(radius+u)*cos(d/radius),z),
    [0,arc/2,arc],curved=True)
run(lambda d,u,z:(7+u,d,z),[-4.86,-3,-1,.91,1.88],open_back=(1,))
run(lambda d,u,z:(d,-2+u,z),[-3.91,-2,0,1.03,2.97,4.52,6.065],
    open_back=(3,),open_front=(1,))
run(lambda d,u,z:(2+u,d,z),[-6.85,-5.22,-4.08,-2.93])
# A low inspection lip in front of CCTV leaves the screen and the
# technician at the end of that spur visible from the cutaway side.
run(lambda d,u,z:(-1+u,d,z),[-1.07,.27,1.86],open_back=(0,))
box(steel,-2.015,-.4,.046,.265,1.34,.235)
box(alum,-2.015,-.4,.174,.275,1.34,.037)
box(orange,-1.873,-.4,.084,.025,1.297,.055)
for v in (-.96,.14): pipe(iron,(-2,v,.193),(-2,v,.229),.04,6)
for x,y in [(7,-4.86),(-1,1.86)]:
    box(steel,x,y,.113,2.26,.151,.243)
    box(alum,x,y,.242,2.19,.168,.041)
    for j in range(9): box(gold,x-.912+j*.221,y,.27,.11,.11,.016,0,.32)
# Blind end of the monitor branch.
box(dark,-4.035,-2,1.004,.26,2.202,2.269,.054)
box(alum,-4.032,-2,2.158,.315,2.29,.063)
for y in [-2.888,-1.103]:
    box(steel,-3.882,y,1.066,.15,.187,2.144)
    box(gold,-3.797,y,1.017,.041,.056,1.645)
for key,p in duct['stations'].items():
    if key=='wires': continue
    x,y=p['x'],p['y']
    device(x,y,key)
    lamp((x+.48,y+.19,1.99),38,1.12,(1,.55,.3) if key!='monitor' else (.3,1,1),(x-.56,y,.47))
for p in duct['fans']:
    x,y=p['x'],p['y']
    for d,r,m in [(.96,.806,navy),(.888,.77,steel),(.832,.705,ink)]:
        pipe(m,(x-d-.12,y,.993),(x-d,y,.993),r,56)
# Splitter fins in the straight, recessed return air filters, tracer pipes.
for x,y in [(3.77,-2),(-2.976,-2)]:
    box(ink,x,y-.946,.958,1.187,.101,1.076)
    for j in range(11): box(steel,x,y-.836,.481+j*.094,1.1,.145,.038)
    box(orange,x,y-.819,1.476,1.087,.119,.054)
for x,y in [(2,-4.665),(7,1.392)]:
    for j in range(8):
        box(alloy,x-.903,y-.348+j*.097,.917,.175,.064,1.142,.009,.29)
    for z in (.364,1.459): box(steel,x-.839,y,z,.095,.815,.076)
for x in [.514,5.235]:
    box(navy,x,-2.924,.927,.77,.15,.821,.04)
    box(sign,x,-2.835,1.046,.71,.074,.422)
    stamp(white,'B1',x,-2.788,1.07,.333)
    for j in range(3): box(steel,x,-2.829,.597+j*.066,.568,.072,.036)
for x,y in [(2,-3.56),(7,1.018),(-1,.103)]:
    for j in range(3):
        for side in (-1,1):
            box(white,x+side*.141,y-j*.171,.029,.312,.045,.009,0,-side*.41)
# Removable anti-slip grates on the service runs and a return-air
# manifold at the T. Keep these flush with the walking surface.
for x,y in [(-1,-2),(2,-2),(7,-2),(7,-3.39),(2,-4.47)]:
    box(steel,x,y,.018,1.069,1.023,.024)
    box(ink,x,y,.031,.956,.904,.019)
    for j in range(10):
        box(alloy,x-.414+j*.092,y,.048,.045,.882,.021,.005)
    for side in (-1,1):
        box(silver,x+.45*side,y,.056,.029,.948,.022)
        box(orange,x,y+.451*side,.052,.928,.035,.017)
for x,y in [(-.968,-2.926),(1.095,-3.511)]:
    east=x>0
    def face(u,z,d=.0):
        return (x+d,y+u,z) if east else (x+u,y+d,z)
    for j,m in enumerate([iron,brass,steel,iron]):
        u=(j-1.5)*.177
        pipe(m,face(u,.13,.074),face(u,1.685,.074),.075)
        for z in (.347,1.473):
            pipe(navy,face(u,z,.074),face(u,z+.105,.074),.088)
    for z in (.756,1.047):
        pipe(steel,face(-.444,z,.156),face(.444,z,.156),.053)
box(navy,6.105,-4,1.287,.118,1.073,.575)
box(orange,6.192,-4,1.302,.086,.972,.504)
stamp(white,'S-8',6.243,-4,1.355,.253,True)
stamp(white,'STEAM',6.243,-4,1.159,.122,True)
lamp((5,1,9),820,6,(.65,.83,1),(2,-2,0))
lamp((1,-4,6),489,5,(.58,.81,1),(0,-3,.84))
lamp((8.72,1.82,5),377,4,(.68,.78,1),(7,0,1))
lamp((7,3,2.58),59,1.77,(.24,.89,1),(6.4,2.7,.32))
lamp((2,-4.91,2.13),31,1,(.25,.84,1),(1.69,-5.49,.26))

w,h=2240,1792
sc.render.resolution_x,sc.render.resolution_y=w,h
cam.data.ortho_scale=w/(96*sqrt(2))
pivot=duct['pivot']
center=Vector((pivot['x'],-pivot['y'],pivot['z']))
cam.location=center+direction*(40+direction.dot(Vector((3.5,-3,1.45))-center))
if '--preview' in sys.argv: sc.cycles.samples=4
render_room(out,'ventilation',centered=True)
