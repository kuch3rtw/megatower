"""Underfloor air return and paired motorised grilles, Blender 4.5 LTS."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from shift_scene import *
from duct_kit import sweep_profile
from lobby_kit import oval, leaves, jade, porcelain, drum

out=Path('/tmp/komachi-stage')
out.mkdir(exist_ok=True)
plan=json.loads(Path('src/pages/home/duct.json').read_text())
shop=json.loads(Path('src/pages/lab/komachi.json').read_text())
hall=json.loads(Path('src/pages/home/lobby.json').read_text())
sc.cycles.samples=14
sc.world.color=(.085,.14,.23)
cold=mat('Fluorescent',(.14,.95,.89),0,.26,4)
warm=mat('Tungsten',(1,.29,.035),0,.31,5)
deck=mat('Deck',(.12,.19,.24),.48,.42,grain=True)
rubber=mat('Gasket',(.004,.012,.02),.15,.62)
oxide=mat('Oxide',(.6,.094,.025),.55,.37)

def bake(name,size):
    w,h=plan[size]
    sc.render.resolution_x,sc.render.resolution_y=w,h
    cam.data.ortho_scale=max(w,h)/(128*math.sqrt(2))
    cam.location=direction*40
    if name=='homeDuct':
        # Record actual Blender projections to catch drift in either plan.
        from bpy_extras.object_utils import world_to_camera_view
        bpy.context.view_layer.update()
        def anchor(t,z):
            x,y,z=at(t,0,z)
            v=world_to_camera_view(sc,cam,Vector((x,-y,z)))
            return [round(v.x*w,3),round((1-v.y)*h,3)]
        data=dict(quarters=anchor(0,plan['depth']), lobby=anchor(end,plan['depth']),
                  turn=anchor((a+b)/2,0), distance=end)
        (out/'homeDuct.anchors.json').write_text(json.dumps(data,indent=2)+'\n')
    render_room(out,name)
    for o in list(sc.objects):
        if o!=cam: bpy.data.objects.remove(o,do_unlink=True)

def hatch(cover):
    lamp((1,1,3),120,2,(.66,.86,1),(0,0,0))
    a=plan['opening']
    if cover:
        box(navy,0,0,.012,a,a,.021)
        for i in range(-4,5):
            box(deck,0,i*.081,.027,.75,.062,.032,.009)
        for s in (-1,1):
            box(iron,s*.32,0,.046,.048,.73,.02)
            for y in (-.31,.31):box(silver,s*.32,y,.061,.024,.024,.012)
        for j in (-.09,.06):
            for s in (-1,1):pipe(cold,(j-.05,s*.14,.06),(j+.05,0,.06),.018)
    else:
        box(rubber,0,0,0,.976,.976,.012)
        for i in range(3):box(iron,0,-.28+.158*i,.01,.58,.041,.018)
        for s in (-1,1):
            box(steel,s*.438,0,.024,.097,.96,.048)
            box(steel,0,s*.438,.024,.78,.097,.048)
            box(cold,0,s*.438,.051,.37,.025,.01)
            for i in range(-3,4):
                box(orange if i%2 else ink,s*.438,i*.107,.05,.077,.081,.013,.003,-.27)
            for t in (-1,1):
                pipe(silver,(s*.439,t*.439,.044),(s*.439,t*.439,.061),.024)
    bake('ventGrate' if cover else 'ventRim','hatch')

def planter():
    # Wheeled enamel plinth. The feet hide the service cutout under the pot.
    box(ink,0,0,.043,.983,.983,.084,.032)
    box(jade,0,0,.109,.962,.962,.067,.028)
    for sign in (-1,1):
        for other in (-1,1):
            box(brass,sign*.392,other*.392,.148,.092,.092,.03)
        box(warm,sign*.483,0,.105,.009,.21,.019)
        box(warm,0,sign*.483,.105,.21,.009,.019)
    for m,z,r,h in [(brass,.135,.355,.052),(jade,.187,.334,.36),(porcelain,.47,.35,.094),
                    (brass,.556,.37,.025),(jade,.58,.366,.058),(rubber,.639,.31,.012)]:
        drum(m,0,0,z,r,h)
    for i in range(20):
        a=i*math.pi/10
        x,y=math.cos(a),math.sin(a)
        pipe(jade,(x*.333,y*.333,.21),(x*.333,y*.333,.47),.014)
    for i in range(21):
        a=i*2.4
        x,y=math.cos(a),math.sin(a)
        z=.755+(i%4)*.078
        r=.27-(i%4)*.05
        leaf=oval(leaves[i%3],x*r,y*r,z,.076,.034,.226)
        leaf.rotation_euler=(0,1.18-(i%4)*.27,-a)
    for x,y,z in [(-.12,.09,1.305),(.165,.065,1.176),(.065,-.142,1.422)]:
        pipe(leaves[2],(0,0,.651),(x,y,z),.017)
        for k in range(6):
            a=k*math.pi/3
            petal=oval(oxide,x+.072*math.cos(a),y+.072*math.sin(a),z,.084,.052,.065)
            petal.rotation_euler.z=-a
        oval(warm,x,y,z+.053,.049,.049,.037)
    lamp((1,1,3),103,2,(1,.76,.53),(0,0,.42))
    lamp((-1,-.6,2),84,1,(.2,.73,1),(0,0,.83))
    bake('ventPlanter','planter')

planter()
hatch(False)
hatch(True)
# Match the successive doorway edges used by transit.ts. Local zero is the
# midpoint between the two ladder feet, with positive u on the cutaway side.
dx=(shop['landing']['x']-shop['passage']['x']+shop['kitchen']['columns']
    +shop['room']['entranceX']-hall['shop']['x']+plan['lobby']['x']-plan['quarters']['x'])
dy=(shop['landing']['y']-shop['passage']['y']+shop['kitchen']['sideLanding']['y']
    -shop['diningDoorY']+shop['room']['rows']+plan['lobby']['y']-plan['quarters']['y'])
R=plan['radius']
a=dy-R
b=a+R*math.pi/2
end=b+dx-R
knots=[a+(b-a)*i/40 for i in range(41)]
def at(t,u,z):
    if t<=a: x,y=u,t
    elif t>=b: x,y=R+t-b,dy-u
    else:
        theta=(t-a)/R
        x,y=R-(R-u)*math.cos(theta),a+(R-u)*math.sin(theta)
    return (x-dx/2,y-dy/2,z)
def local(t,u,z):
    return at(t,u if t<(a+b)/2 else -u,z)
def plate(m,t,u,z,w,d,h,bevel=.012):
    if t>=(a+b)/2: u=-u
    if t+w/2<=a or t-w/2>=b:
        box(m,*at(t,u,z),w,d,h,bevel,0 if t>=b else math.pi/2)
    else:
        sweep_profile(at,knots,m,t-w/2,t+w/2,[(u-d/2,z-h/2),(u+d/2,z-h/2),(u+d/2,z+h/2),(u-d/2,z+h/2)])
def line(m,t,u,z,t2,u2,z2,r):pipe(m,local(t,u,z),local(t2,u2,z2),r)
n=18
step=(end+1.6)/n
for i in range(n):
    t=(i+.5)*step-.8
    plate(ink,t,0,-.18,step,1.97,.31,.033)
    plate(deck,t,0,-.035,step-.012,1.75,.07)
    plate(navy,t,-.89,.59,step-.007,.12,1.34,.026)
    plate(steel,t,-.813,.62,step-.09,.06,.91)
    plate(deck,t,-.771,.64,step-.16,.045,.78)
    plate(iron,t,-.906,1.27,step-.01,.28,.08)
    plate(steel,t,.905,-.066,step-.008,.135,.17)
    plate(ink,t,.983,-.12,step-.13,.03,.13)
    for j in (-1,1):
        plate(gold,t,j*.65,.006,.56,.035,.01)
        for k in (-1,1):plate(silver,t+k*.36,j*.77,.012,.038,.038,.024)
    plate(iron,t-step*.47,-.76,.642,.067,.145,1.23)
    for k in range(6):plate(ink,t,-.738,.425+k*.081,.57,.04,.034)
    if i%3==1:
        plate(ink,t,-.72,1.09,.88,.155,.16)
        plate(cold,t,-.626,1.077,.71,.043,.063)
        plate(cold,t,.998,-.12,.42,.015,.025)
        lamp(local(t,-.58,1.05),16,.73,(.14,.86,1),local(t,.16,0))
    else:plate(orange,t,.998,-.12,.19,.015,.049)
    for j in (-1,1):
        for k in (-1,1):
            plate(iron,t+j*.39,k*.58,.011,.106,.066,.015)
            plate(brass,t+j*.39,k*.58,.021,.036,.035,.01)
    if i%3==0:
        plate(ink,t,-.65,.638,.4,.19,.58,.035)
        plate(oxide,t,-.541,.638,.362,.039,.505,.017)
        for k in range(3):plate(silver,t,-.514,.54+k*.067,.21,.03,.021)
        plate(warm,t,-.505,.772,.095,.028,.04)
    if i%4==2:
        for j in (-1,1):line(silver,t-.14,j*.28,.016,t+.08,0,.016,.027)
    if i%2==0:lamp(local(t,.48,2.7),21,2.6,(.47,.69,1),local(t,0,0))
for u,z,r,m in [(-.68,.17,.073,oxide),(-.66,.31,.036,brass),(.85,-.37,.063,iron)]:
    cord(m,[at(t,u,z) for t in [-.8,*knots[:21]]],r)
    cord(m,[at(t,-u,z) for t in [*knots[20:],end+.8]],r)
    for k in range(1,n):
        t=k*step-.8
        line(steel,t-.034,u,z,t+.034,u,z,r+.023)
for side in (-1,1):
    t=0 if side<0 else end
    for j in (-1,1):line(orange,t+j*.32,-.55,0,t+j*.32,-.55,plan['depth'],.044)
    for i in range(8):line(silver,t-.32,-.55,.205+i*.309,t+.32,-.55,.205+i*.309,.028)
    plate(warm,t,-.55,plan['depth'],.72,.085,.06)
    lamp(local(t,.2,2.22),57,1.22,(1,.42,.13),local(t,-.52,.1))
    plate(steel,t+side*.71,0,.07,.11,1.82,.33)
    for j in range(4):plate(orange,t+side*.71,j*.38-.55,.24,.12,.17,.045)
bake('homeDuct','shaft')
