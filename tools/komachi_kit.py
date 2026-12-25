"""Komachi fittings. Coordinates follow the game grid, including the sign faces."""
from functools import lru_cache
import random
from shift_scene import *

honey = mat('Rice paper',(1,.43,.09),0,.46,3.8)
scarlet = mat('Silk',(1,.048,.006),.05,.34,1.35)
ice = mat('Marquee',(.016,.65,1),.1,.28,2.4)
lacquer = mat('Lacquer',(.39,.024,.01),.31,.24)
wood = mat('Timber',(.32,.107,.041),.08,.42,grain=True)
seat_heights = json.loads(Path('src/pages/lab/komachi.json').read_text())['seatHeights']
archive = Path('../megastack-materials/art')
families = dict(stove='2099', sink='2099', bar='service', prep='service', till='service',
                chair='night', table='night', vending='line')

@lru_cache(None)
def model(kind):
    path = (archive/'komachi-cold/Komachi.blend' if kind=='komachi' else
            archive/('komachi-'+families[kind])/kind/(kind+'.blend'))
    group = bpy.data.collections.new(kind)
    with bpy.data.libraries.load(str(path.resolve()),link=False) as (src,dst):
        dst.objects = src.objects
    for o in dst.objects:
        if o.type in ('LIGHT','CAMERA'): continue
        if not o.parent: o.rotation_euler.z = 0
        if kind=='stove' and o.name.startswith(('Pressure cap','Handle foot','Cap grip','Relief','Valve','Cam lock','Latch pin')): continue
        if kind=='prep' and (o.name=='Bowl' or (o.name.startswith('Rolled rim') and o.location.z>1.38 and abs(o.location.x+.592)<.001)): continue
        group.objects.link(o)
    return group

def drum(m,x,y,z,r,h):
    pipe(m,(x,y,z),(x,y,z+h),r,48)

def furniture(kind,x,y,angle):
    if kind=='stool':
        for m,z,r,h in [(iron,0,.39,.07),(brass,.07,.17,.08),(steel,.15,.105,.51),
                        (brass,.6,.34,.05),(wood,.65,.44,.085),(lacquer,.735,.422,.112),(orange,seat_heights['stool']-.012,.39,.012)]:
            drum(m,x+.5,y+.5,z,r,h)
        return
    spec, = Path('art').glob(f'komachi-*/**/{kind}_{angle}.json')
    w,d = json.loads(spec.read_text())['footprint']
    x,y = x+w/2,y+d/2
    if kind=='chair': y += .09 if angle==0 else -.09
    o=bpy.data.objects.new(kind,None)
    sc.collection.objects.link(o)
    o.instance_type='COLLECTION'
    o.instance_collection=model(kind)
    o.location=(x,-y,0)
    o.rotation_euler.z=math.radians(angle)
    if kind=='table':
        box(lacquer,x-.62,y,1.204,.53,.221,.028)
        box(ink,x-.62,y,1.222,.49,.204,.014)
        for j,m in enumerate((teal,ink,scarlet)):
            a=x-.79+j*.17
            drum(m,a,y,1.23,.068,.174-j*.032)
            if j: drum(orange if j==1 else iron,a,y,1.404-j*.032,.055,.048)
            else:
                for i in range(7):
                    pipe(wood if i%2 else gold,(a,y,1.35),(a+.028*(i-3),y+.033*(i%3-1),1.605+.014*(i%4)),.009)
    if kind=='stove':
        drum(timber,x+.019,y+.453,1.548,.322,.009)
        drum(brass,x+.019,y+.453,1.557,.332,.008)
        drum(mat('Shoyu',(.23,.061,.009)),x+.019,y+.453,1.565,.32,.003)

def oval(m,x,y,z,a,b,c):
    mesh=bpy.data.meshes.new('Silk')
    bm=bmesh.new()
    bmesh.ops.create_uvsphere(bm,u_segments=32,v_segments=20,radius=1)
    bm.to_mesh(mesh)
    bm.free()
    o=obj(mesh,m,(x,y,z))
    o.scale=(a,b,c)
    for f in mesh.polygons: f.use_smooth=True
    return o

def lantern(y,z,x=.52,top=3.01,bracket=0):
    pipe(iron,(bracket,y,top),(x,y,top),.03)
    pipe(ink,(x,y,z),(x,y,top),.014)
    oval(scarlet,x,y,z,.218,.218,.373)
    for i in range(-7,8):
        drum(warm,x,y,z+i*.043,.22*math.sqrt(1-(i*.043/.375)**2),.009)
    for i in (-1,1): drum(ink,x,y,z+i*.331-.037,.127,.074)
    stamp(honey,'麺',x+.226,y,z,.216,True)
    lamp((x+.05,y,z-.32),14,.55,(1,.24,.046),(x,y,1))

def koi(x,y,z):
    # Bent lantern spine, tapering silk sections and luminous wire ribs.
    def p(a,b,c=0): return (x+a,y+c,z+b)
    def line(m,coords,r): cord(m,[p(*pt) for pt in coords],r)
    for fin in [[(.09,.2),(.58,.65),(1.2,.51),(.98,.26)],
                [(.59,-.23),(1.17,-.55),(1.03,-.21)],
                [(1.85,.13),(2.62,.78),(2.47,.31),(2.16,.06),(2.65,-.27),(2.12,-.22)],
                [(.01,-.12),(.39,-.61),(.69,-.61),(.48,-.22)]]:
        front = -.1 < fin[0][1] or fin[0][0]>.4
        points=[p(a,b,0 if front else .335) for a,b in fin]
        mesh=bpy.data.meshes.new('Fin')
        mesh.from_pydata([(a,-b,c) for a,b,c in points],[],[list(range(len(points)))])
        obj(mesh,scarlet,(0,0,0))
        cord(warm,points+[points[0]],.018)
        cord(honey,[points[0],points[2]],.012)
    rings=[(-.48,-.065,.048),(-.39,.015,.19),(-.24,.04,.304),(-.04,.04,.377),
           (.18,.028,.407),(.4,0,.414),(.62,-.045,.39),(.84,-.082,.34),
           (1.06,-.105,.287),(1.28,-.097,.232),(1.48,-.054,.182),(1.68,.012,.124),(1.9,.079,.089),(2.05,.095,.058)]
    prev=None
    for j,(a,b,r) in enumerate(rings):
        edges=[p(a,b+r*math.cos(i*math.pi/12),r*.75*math.sin(i*math.pi/12)) for i in range(24)]
        cord(honey if j in (0,4,13) else warm,edges+[edges[0]],.013)
        if prev:
            mesh=bpy.data.meshes.new('Koinobori')
            mesh.from_pydata([(u,-v,w) for u,v,w in prev+edges],[],[(i,(i+1)%24,(i+1)%24+24,i+24) for i in range(24)])
            obj(mesh,honey if j in (4,8,9,12) else scarlet,(0,0,0))
        prev=edges
    for m,c,r in [(honey,.196,.105),(ink,.219,.079),(glow,.25,.026)]:
        oval(m,*p(-.193,.116,c+.053),r,.052,r)
    for j in (5,6,9,10):
        a,b,r=rings[j]
        for k in (-1,0,1):
            line(honey,[(a-.078*math.sin(t*math.pi/8),b+r*(k*.45+.22*math.cos(t*math.pi/8)),
                         r*.78*math.sqrt(1-(k*.45+.22*math.cos(t*math.pi/8))**2)+.018) for t in range(9)],.009)
    for i in (-1,1):
        line(honey,[(-.44,-.06,.105),(-.67,-.14,.17),(-.91,i*.22,.18),(-1.25,i*.13,.14)],.013)
    for i in range(3):
        oval(ice,*p(-.8-i*.32,.24+i*.16),.055,.052,.055)
    for a in (.28,1.75): pipe(brass,p(a,0),p(a,3.06-z),.008)

# Window booth modules share the seat and table heights of the Night guests.
def booth_seat(x,y,w,d):
    box(iron,x,y,.34,w-.02,d-.13,.63,.035)
    box(wood,x,y+.424,.46,w-.012,.048,.32,.018)
    box(brass,x,y+.451,.55,w-.02,.02,.025)
    box(lacquer,x,y+.08,.73,w-.009,.82,.22,.07)
    box(orange,x,y+.092,seat_heights['bench']-.018,w-.058,.71,.036,.017)
    box(iron,x,y-.306,1.08,w,.17,1.26,.056)
    for i in range(5):
        box(lacquer,x+(i-2)*.195,y-.195,1.24,.19,.175,.84,.065)
    box(brass,x,y-.293,1.712,w,.151,.032,.01)

def window_table(x,y,w,d):
    for a in ((0,) if w==1 else (-.58,.58)):
        box(iron,x+a,y,.091,.52,.62,.135,.04)
        box(teal,x+a,y,.58,.33,.41,.92,.032)
        for i in range(4):box(brass,x+a+(i-1.5)*.069,y+.209,.58,.018,.02,.82)
    box(lacquer,x,y,1.056,w-.08,d-.09,.148,.038)
    box(brass,x,y,1.105,w-.046,d-.06,.032,.014)
    box(wood,x,y,1.155,w-.022,d-.022,.084,.035)
    for a in ((0,) if w==1 else (-.5,.5)):
        drum(ink,x+a,y,1.2,.317,.009)
        drum(brass,x+a,y,1.21,.294,.004)
        drum(iron,x+a,y,1.214,.283,.004)
    if w==1: return
    for i,m in enumerate((cream,orange,teal)):
        drum(m,x,y-.21+i*.18,1.201,.072,.16)
        drum(ink,x,y-.21+i*.18,1.36,.06,.033)

def ticket_machine(x,y,w,d):
    # A low ticket dispenser. The order keys and receipt face the entrance.
    box(ink,x,y,.11,.86,.78,.2,.04)
    box(lacquer,x,y,.88,.89,.76,1.54,.064)
    box(cream,x,y+.036,1.07,.846,.8,1.115,.052)
    box(iron,x,y+.45,1.113,.78,.06,.942,.027)
    box(teal,x,y+.487,1.427,.724,.025,.225)
    stamp(honey,'食 券',x,y+.508,1.433,.164)
    for i in range(4):
        for j in range(3):
            a=x-.269+i*.179
            box((honey,mint,cream,orange)[(i+j)%4],a,y+.491,1.215-j*.13,.141,.032,.089,.009)
            box(iron,a,y+.51,1.203-j*.13,.083,.01,.012)
    box(silver,x,y+.493,.761,.58,.071,.11)
    box(ink,x,y+.531,.77,.53,.012,.054)
    box(cream,x,y+.56,.71,.226,.018,.12)
    box(iron,x,y+.39,.383,.53,.06,.145)
    for i in range(7):box(ink,x+.45,y-.18+i*.06,.49,.024,.024,.34)
    for z in (.19,1.6):box(brass,x,y,z,.91,.798,.029,.012)
    box(teal,x,y,1.652,.862,.72,.045,.02)
    lamp((x,y+.61,1.4),5,.42,(1,.35,.08),(x,y+.7,.4))

def cupboard(x,y,w,d):
    box(ink,x,y,.54,.935,.93,1.033,.028)
    box(teal,x,y,.6,.952,.947,.94,.037)
    for j in range(2):
        box(iron,x,y+.482,.387+j*.43,.865,.04,.405,.019)
        box(steel,x,y+.509,.388+j*.43,.818,.018,.371,.008)
        box(silver,x,y+.53,.505+j*.43,.53,.051,.041)
    for i in range(9): box(iron,x+.48,y-.34+i*.08,.5,.022,.03,.57)
    box(silver,x,y,1.122,.99,.986,.115,.023)
    for i in range(2):
        for j in range(3+i):
            drum(cream,x+.405*i-.21,y,1.19+j*.064,.178,.065)
            drum(teal,x+.405*i-.21,y,1.215+j*.064,.18,.012)

def staff_gate(x,y,w,d):
    # A closed saloon gate in the service break between the two counters.
    y+=.29
    for a in (-.46,.46):
        box(iron,x+a,y,.625,.067,.11,1.25)
        for z in (.54,1.02): box(brass,x+a,y,z,.082,.132,.093)
    box(wood,x,y,.81,.842,.093,.7,.035)
    for i in range(-4,5):box(lacquer,x+i*.09,y+.052,.808,.065,.028,.647)
    box(brass,x,y,1.166,.86,.104,.04)
    box(iron,x,y+.079,.87,.734,.04,.252)
    stamp(honey,'S T A F F',x,y+.107,.873,.129)

def service_pass(x,y):
    # The kitchen side sits inside the wall, flush with the guest counter.
    box(iron,x+.5,y+1,.537,.984,1.99,1.12)
    box(steel,x+.5,y+1,1.13,.997,1.99,.12,.02)
    for i in range(2):
        a=y+i+.5
        box(teal,x+.985,a,.606,.049,.95,.89,.018)
        for k in range(7):
            box(ink,x+1.011,a,.367+.049*k,.012,.626,.02)
        box(silver,x+1.013,a,.922,.027,.56,.035)
        box(ink,x+.48,a,1.193,.63,.784,.01,.004)
        for k in range(6):box(brass,x+.24+k*.092,a,1.2,.016,.68,.007,.002)
    for a in (y+.182,y+1.818):
        for j in range(3):
            drum(cream,x+.72,a,1.2+j*.061,.16,.06)
            drum(teal,x+.72,a,1.227+j*.061,.162,.013)
