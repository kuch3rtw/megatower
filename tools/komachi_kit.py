"""Komachi fittings. Coordinates follow the game grid, including the sign faces."""
from functools import lru_cache
import random
from shift_scene import *

honey = mat('Rice paper',(1,.43,.09),0,.46,3.8)
scarlet = mat('Silk',(1,.048,.006),.05,.34,1.35)
ice = mat('Marquee',(.016,.65,1),.1,.28,2.4)
lacquer = mat('Lacquer',(.39,.024,.01),.31,.24)
wood = mat('Timber',(.32,.107,.041),.08,.42,grain=True)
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
                        (brass,.6,.34,.05),(wood,.65,.44,.085),(lacquer,.735,.422,.112),(orange,.847,.39,.012)]:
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

def lantern(y,z):
    x=.52
    pipe(iron,(0,y,3.01),(x,y,3.01),.03)
    pipe(ink,(x,y,z),(x,y,3.01),.014)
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
