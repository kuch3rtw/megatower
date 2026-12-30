"""Build the two connected floors and bake their Shift camera passes."""
import sys
import random
from mathutils import Matrix
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from sorting_kit import *
from warehouse_assets import floor_tiles, railing

plan=json.loads(Path('src/pages/shift/sorting/layout.json').read_text())
rooms=plan['rooms']
line=plan['line']
turn,entry,inlet_cell,receiver=line['exception']
channel=line['channel']
low=channel['level']
pits=[(line['junction'][0],line['crawl'][1]),tuple(receiver)]
cutouts=set(map(tuple,channel['grates']+[channel['window']])) | set(pits)
out=Path('/tmp/megastack-sorting-overview' if '--overview' in sys.argv else '/tmp/megastack-sorting-restored')
if '--out' in sys.argv: out=Path(sys.argv[sys.argv.index('--out')+1])
out.mkdir(exist_ok=True,parents=True)
rng=random.Random(17)
ambient=(.063,.118,.218)
sc.world.color=ambient
for i,material in enumerate(floors):deck_finish(material,i)
for material in [navy,steel,iron,blue,teal,gold,orange]:mill_finish(material)
tiles={id:floor_tiles(room) for id,room in rooms.items()}
all_tiles=set(tiles['sorting']+tiles['vault'])
routes=json.loads(Path('src/pages/sorting/layout.json').read_text())
bridges=set(floor_tiles({'floor':routes['bridge']}))
store=set(floor_tiles({'floor':routes['store']}))
assert set(tiles['vault'])-bridges==store
doors=sorted((x,y) for x,y in store if (x,y+1) in bridges and
             [[x,y+1],[x,y]] not in plan['closedEdges'])
assert len(doors)==2
groups={}
def group(name):
    col=bpy.data.collections.new(name)
    sc.collection.children.link(col)
    groups[name]=col
    for o in list(sc.collection.objects):
        if o.type=='CAMERA': continue
        col.objects.link(o)
        sc.collection.objects.unlink(o)
    return col

def moving(name,x,y,z):
    col=group(name)
    root=bpy.data.objects.new(name,None)
    root.location=(x,-y,z)
    root.empty_display_size=.22
    col.objects.link(root)
    for o in col.objects:
        if o!=root:
            o.parent=root
            o.location-=root.location
    return root

def bay(id):
    room=rooms[id]
    deck(tiles[id],all_tiles,bridges,plan['lift'] if id=='sorting' else None,rng,cutouts)
    perimeter(tiles[id],all_tiles,bridges,tuple(entry) if id=="vault" else None,cutouts)
    for x,y in sorted(cutouts.intersection(tiles[id])):
        box(ink,x,y,low-.29,.995,.995,.12)
        if (x,y) not in pits:
            channel_cover(x,y,y==receiver[1] if id=='vault' else x!=line['junction'][0], [x,y]==channel['window'])
    for x,y in plan['supports']:
        if (x,y) in tiles[id]:
            trestle(x,y)
            if (x,y) in bridges:bridge_support(x,y)
    for (x,y),(_,other) in plan['closedEdges']:
        if (x,y) in tiles[id]:footbridge_barrier(x,(y+other)/2)
    for axis,line_at,first,last in room['walls']:
        if axis=='y' and 'rack' in room:
            recessed_rack(line_at,first,last,**room['rack'],label_x=plan['sign'][0],shaft=receiver[0])
        else:
            panel(axis,line_at,first,last)
    grate(*room['hatch'])
    assets.stock(room['stock'])
    group(id+' / structure')
    return room['fixtures']

def oriented(make,x,y,angle):
    # Reuse the warehouse kit in local coordinates about its fixture centre.
    before=set(sc.collection.objects)
    result=make()
    pivot=Matrix.Translation((x,-y,0))
    transform=pivot @ Matrix.Rotation(angle,4,'Z') @ pivot.inverted()
    bpy.context.view_layer.update()
    for item in set(sc.collection.objects)-before:
        item.matrix_world=transform @ item.matrix_world
    return result

def at(rect):
    a,b,c,d=rect
    return (a+b)/2,(c+d)/2

def inlet(x,y,z,w):
    box(ink,x,y,.045,w,w,.09)
    for side in (-1,1):
        box(navy,x+side*(w/2-.022),y,z/2,.044,w,z-.035)
        box(navy,x,y+side*(w/2-.022),z/2,w,.044,z-.035)
    for s in (-1,1):
        box(steel,x,y+s*w/2,z/2,w,.08,z)
        box(gold,x,y+s*w/2,z,w,.094,.048)
        for i in range(5): box(ink,x-.4+i*.2,y+s*w/2,z+.026,.089,.092,.008)
    box(ink,x,y+w/2+.055,z/2,.83,.03,.591)
    stamp(white,'IN',x,y+w/2+.08,z/2,.31)
    box(mint,x,y+w/2+.08,.89,.49,.026,.034)

def pedestal(x,y,h):
    box(navy,x,y,h/2,.92,.9,h,.04)
    box(teal,x,y+.453,h*.5,.809,.048,h*.78)
    box(iron,x,y,h-.05,1,.95,.084)
    for s in [-1,1]: box(gold,x,y+s*.45,h,.963,.076,.045)
    for i in range(4): box(steel,x,y+.49,h*.27+i*.082,.575,.038,.036)

def junction(x,y,z):
    pipe(navy,(x,y,z-.17),(x,y,z+.004),.553,32)
    pipe(steel,(x,y,z+.008),(x,y,z+.032),.49,32)
    for i in range(-2,3): box(iron,x+i*.14,y,z+.04,.063,.713,.02,.004)
    for i in range(2): box(gold,x-.135+i*.27,y-.06,z+.062,.413,.071,.02,rot=(-1 if i else 1)*.65)

s=bay('sorting')
railing(plan['rail'],box,iron,gold)
x,y=at(s['power'])
generator(x,y)
lamp((x+.41,y-.34,1.96),32,.52,(1,.56,.23),(x,y,.64))
dispatch_post(s['post'],plan['turnstile'],plan['observation']['lens'])
breaker(*at(s['breaker']),plan['controls']['disconnect'])
release_panel(*plan['controls']['panel'])
sx,sy=at(plan['desk'])
oriented(lambda:desk(sx,sy,2,compact=True),sx,sy,-math.pi/2)
stool(*plan['chair'])
for j in range(9): box(gold,3.16+.38*j,5.55,.015,.254,.058,.02)
lx,ly=plan['lift']
for u in [-.46,.46]:
    box(gold,lx+u,ly,.05,.058,.97,.014)
for v in [-.46,.46]:box(gold,lx,ly+v,.05,.94,.055,.014)
for j in (-1,1):
    box(warm,lx+j*.16,ly,.06,.375,.076,.02,rot=j*.6)
stamp(white,'L0  /  01',4.5,9.69,-.61,.251)
for j in range(4):
    box(paper,sx-.23,sy+.76,1.093+j*.012,.299,.216,.009,.003,rot=rng.uniform(-.13,.13))
for row in (8,9):
    lamp((sx+.02,row,1.47),3,.49,(.16,.85,1),(sx-.6,row,1.05))
# Fixed lamps spill onto the desk, crosswalk and floor below the conveyor.
# Keep these out of the isolated parcel and turnstile passes.
work_pool((2.6,8.65,3.8),(2.45,8,.9),1580,(.58,.9,1),61)
work_pool((8.5,8.5,4.6),(8,9,0),2800,(.37,.74,1),55)
work_pool((3.65,5.25,4.87),(3.3,4,.9),2370,(1,.68,.39),59)
work_pool((6.82,5.58,4.2),(6.1,4.81,0),1110,(.48,.81,1),47)
group('sorting / controls')
x,y=at(s['intake'])
z,w=line['height'],line['width']
inlet(x,y,z,w)
first,last,_,_=s['belt']
rollers((first-.49,y),(last-.5,y),z,gold,w)
for i in range(first,last+1):
    if i in (line['crawl'][0],last): continue
    box(teal,i,y,.516,.935,.928,1.01,.026)
    for j in range(3): box(iron,i,y+.47,.27+j*.166,.74,.03,.086)
    box(glow,i,y+.49,.897,.51,.018,.046)
for dx in [-.455,.455]:
    box(navy,line['crawl'][0]+dx,y,.5,.067,.942,1)
    box(glow,line['crawl'][0]+dx,y+.479,.55,.033,.021,.78)
sorter(line['scanner'],y,z,w)
scanner_guard(x,line['scanner'],y,z,w)
pedestal(*at(s['tray']),z)
# Vertical transfer to the low diverter. The patrol crosses at floor level.
for a in [-.427,.427]:
    box(iron,last+a,3.43,.6,.078,.09,1.2)
    box(warm,last+a,3.48,.65,.03,.024,.72)
jx,jy=line['junction']
rollers((last,3.52),(jx,jy+.46),low,gold)
dx,dy=line['district']
dock=(dx-.51,dy)
rollers((jx+.46,jy),dock,low,teal)
assert turn==[jx,receiver[1]] and turn[1]==entry[1]==inlet_cell[1]
rollers((jx,jy-.46),(turn[0],turn[1]+.47),low,gold)
junction(*turn,low-.072)
rollers((turn[0]-.47,turn[1]),entry,low,gold,.94)
junction(jx,jy,low-.072)
# Structural beds under the suspended spans.
for a,b in [((jx,jy),turn),(turn,entry),((jx,jy),dock)]:
    ux,uy=b[0]-a[0],b[1]-a[1]
    box(navy,a[0]+ux/2,a[1]+uy/2,low-.32,math.hypot(ux,uy),.86,.27,rot=-math.atan2(uy,ux))
# Reinforced side port; two leaves retract into the jambs.
ex,ey=entry
port=ex+channel['shutterOffset']
for side in [-1,1]:
    box(navy,ex+.12,ey+side*.59,low+.48,.26,.16,1.08)
    box(warm,ex+.265,ey+side*.59,low+.48,.024,.054,.78)
box(iron,ex+.12,ey,low+.98,.29,1.34,.14)
box(gold,ex+.27,ey,low+.98,.04,1.18,.098)
dispatch_shaft(dx,dy,low,line['dropDepth'])
for side in [-1,1]:
    box(steel,last+side*.48,y,.52,.06,.082,1.04)
    box(orange,last+side*.48,y+.036,.78,.062,.025,.291)
group('sorting / route')
watch=plan['observation']
cx,cy,cz=watch['lens']
camera_lights=oriented(lambda:surveillance_camera(cx,cy,cz),cx,cy,2.12)
moving('sorting / cctv',cx,cy,cz-1.51)
monitor_lights=oriented(lambda:monitor_tally(*watch['monitor']),*watch['monitor'][:2],-math.pi/2)
moving('sorting / tally',*watch['monitor'])
rollers(dock,(dx+.47,dy),low,teal,.91)
moving('sorting / dispatch',dx,dy,low)
lenses=scan_head(line['scanner'],y,z,w)
moving('sorting / optics',line['scanner'],y,z)
for side in (-1,1):
    center=ey+side*.26
    box(teal,port,center,low+.456,.066,.519,.886)
    for h in (.135,.31,.485,.66,.835):
        box(steel,port+.041,center,low+h,.032,.46,.115)
    box(gold,port+.062,center-side*.206,low+.456,.032,.084,.86)
    box(warm,port+.083,center-side*.206,low+.456,.018,.052,.28)
    moving('sorting / port '+str(side),port,center,low)
# Lockable guard on the pickup side, above the crawl space.
px,py=line['crawl']
for h in (.13,.42,.71):box(iron,px,py+.55,z+h,.87,.05,.052)
for side in (-1,1):box(steel,px+side*.405,py+.55,z+.42,.046,.054,.612)
box(gold,px,py+.55,z+.73,.89,.06,.044)
box(warm,px,py+.59,z+.73,.23,.034,.044)
moving('sorting / cover',px,py+.55,z)
rollers((last-.5,y),(last+.48,y),z,gold,w)
moving('sorting / transfer',last,y,z)
for side in [-1,1]:
    box(steel,x,y+side*.24,z+.012,.939,.464,.036)
    for n in range(5): box(ink,x-.368+n*.182,y+side*.24,z+.036,.031,.344,.019)
    moving('sorting / leaf '+str(side),x,y+side*.24,z)
rollers((x-.4,y),(x+.4,y),z-.312,teal,.764)
moving('sorting / carrier',x,y,z-.312)
bx,by=plan['controls']['disconnect']
for state in ('indicator','indicatorLocked'):
    breaker_signal(bx,by,state=='indicatorLocked')
    moving('sorting / '+state,bx,by,.6)
gx,gy=plan['turnstile']
turnstile_arm(gx,gy+.18,.89)
moving('sorting / turnArm',gx,gy+.18,.89)
assets.carton(6.6,jy,.17,.81,.706,.61,1)
moving('sorting / district cargo',6.6,jy,.17)
briefcase(2.42,4,z)
moving('sorting / K-17',2.42,4,z)
v=bay('vault')
inspection_island(v['inspection'],rooms['vault']['terminal'])
for y in [-8.39,-5.56]:
    pipe(orange,(-4.3,y,.1),(-4.3,y,3.37),.085)
    for z in [.28,.85,2.31,3.03]:pipe(iron,(-4.3,y,z-.061),(-4.3,y,z+.061),.106)
lamp((-.48,-8.63,2.76),51,2.6,(.39,.74,1),(-1,-10,1.42))
lamp((-.43,-7.41,2.96),65,1.3,(1,.61,.22),(0,-7,.6))
group('vault / quarantine')
# Straight recessed run from the side wall to the receiver.
rollers(entry,(receiver[0]+.5,receiver[1]),low,gold,.93)
rx,ry=receiver
sx,sy,sz=rooms['vault']['rack']['slot']
rollers((rx,ry-.5),(rx,sy+.41),low-.129,teal,.965)
box(iron,rx,sy,low-.22,.972,.86,.12)
group('vault / spur')
stacker_tray(rx,sy,low)
moving('vault / carriage',rx,sy,low)
for side in (-1,1):
    y=ry+side*.51
    receiver_clamp(rx,y,.7)
    moving('vault / jaw '+str(side),rx,y,.7)
px,py=rooms['vault']['terminal']['panel']
console_face(px,py,active=True)
moving('vault / requestLight',px,py,2.15)
pedestal(*at(v['receiver']),.7)
for side in (-1,1):
    box(warm,.47*side,-7,.714,.051,.99,.025)
    box(warm,0,-7+.47*side,.714,.99,.051,.025)
moving('vault / riser',0,-7,.71)

vault_shell(store,doors,entry)
group('vaultFront / envelope')
for id,lights in {
 'vaultFront':[((2,-3,10),460,7,(.47,.72,1),(-1,-5,2)),
               ((1,-1,3.8),205,2,(1,.56,.27),(1,-4.5,1.7)),
               ((-2,2,3.7),145,2,(.35,.76,1),(-3,-.5,1.5)),
               ((5,-5,4),143,3,(.45,.78,1),(2,-6,1.5))],
 'sorting':[((7.7,6.1,8.5),920,6,(.49,.72,1),(3,3,0)),((3.55,3.61,4.8),310,2.72,(1,.66,.33),(3.4,4,.1)),
 ((.88,6.9,3.2),201,1.21,(1,.49,.159),(.7,5.9,0)),((7.4,1.3,4),270,2,(1,.36,.15),(6,2,0)),
 ((2.6,7.7,2.75),220,2,(.17,.55,1),(1.1,4.5,0)),((1.7,-1,4),153,2.1,(.35,.81,1),(2,0,0)),
 ((8,8,4),160,2,(.29,.68,1),(8,9,0))],
 'vault':[((3,-3,8.5),800,5,(.49,.72,1),(-1,-6,0)),((-.14,-8.7,3.7),185,2,(1,.32,.11),(0,-7,.14)),
 ((-3.1,-3,3.8),152,2,(.23,.64,1),(-3,-4,.71)),((3,-6,4),221,2,(1,.6,.31),(1,-7,0)),
 ((-2,-.41,4.1),161,2,(.43,.7,1),(-2,-3,0))]}.items():
    # Narrow working pools above the scanner, desk, lift and receiver.
    # Retain soft blue bounce for legibility outside the work areas.
    for j,(pos,power,size,rgb,target) in enumerate(lights):
        lamp(pos,power*(.32 if j==0 else .44),size,rgb,target)
    if id=='sorting':
        work_pool((3.65,5.25,4.87),(3.3,4,.9),850,(1,.66,.32),56)
        work_pool((2.6,8.65,3.8),(2.45,8,.9),515,(.55,.88,1),57)
        work_pool((8.5,8.5,4.6),(8,9,0),690,(.36,.71,1),52)
        work_pool((6.9,1.3,4.6),(6,2.4,0),645,(1,.37,.14),52)
        work_pool((1.5,-1.3,4.5),(1.6,-.6,0),635,(.34,.73,1),48)
    elif id=='vault':
        work_pool((.6,-6.8,4.2),(0,-7,.6),545,(1,.52,.18),49)
        work_pool((-2,-5.7,5.1),(-3,-7,1.72),430,(.34,.83,1),54)
        work_pool((1,-4,4),(1,-5,0),420,(.37,.64,1),47)
    group(id+' / lights')

def frame(camera,center,size):
    cx,cy,cz=center
    camera.location=Vector((cx,-cy,cz))+direction*40
    camera.data.ortho_scale=max(size)/(96*math.sqrt(2))
    sc.render.resolution_x,sc.render.resolution_y=size
    sc.camera=camera

cams={}
for id,room in rooms.items():
    c=cam.copy()
    c.data=cam.data.copy()
    c.name='Shift / '+id
    sc.collection.objects.link(c)
    frame(c,room['camera'],plan['raster'])
    cams[id]=c
# Store independent transforms in the asset. The game bakes a static deck
# and individual moving props with the same orthographic camera basis.
pieces={}
for label,col in groups.items():
    for o in col.objects:
        if o.type=='EMPTY':
            pieces[label.split(' / ')[1]]=o
cam.name='Overview / district 12'
frame(cam,[2,-.5,-.1],(2880,2688))
sc.name='MEGATOWER / Без накладной'
sc.cycles.use_auto_tile=False
sc.cycles.samples=16
sc.render.filepath='//sorting.webp'
sc.render.fps=24
sc.frame_start=1
sc.frame_end=360
def animate(name, keys):
    o=pieces[name]
    for f,x,y,z in keys:
        o.location=(x,-y,z)
        o.keyframe_insert(data_path='location',frame=f)
    for curve in o.animation_data.action.fcurves:
        for key in curve.keyframe_points: key.interpolation='LINEAR'
z=line['height']
for side in [-1,1]:
    animate('leaf '+str(side),[(f,1,4+side*d,z) for f,d in [(1,.24),(13,.73),(51,.73),(67,.24)]])
animate('carrier',[(1,1,4,.28),(13,1,4,.28),(38,1,4,z+.07),(46,1,4,z+.07),(60,1,4,.28)])
animate('transfer',[(1,5,4,z),(130,5,4,z),(143,5,4,low),(158,5,4,low),(181,5,4,z)])
animate('riser',[(1,0,-7,.71),(245,0,-7,.71),(279,0,-7,low+.01),(330,0,-7,low+.01),(350,0,-7,.71)])
animate('K-17',[(1,1,4,.28),(13,1,4,.28),(38,1,4,z+.07),(64,2.42,4,z),(83,line['scanner'],4,z),
    (106,line['scanner'],4,z),(130,5,4,z),(143,5,4,low),(167,jx,jy,low),(266,*turn,low),
    (289,*entry,low),(299,*inlet_cell,low),(330,*receiver,low),(350,*receiver,.7)])
bottom=low-line['dropDepth']
animate('district cargo',[(1,jx,jy,low),(64,6.6,jy,low),(101,dx,dy,low),(105,dx,dy,low),(124,dx,dy,bottom)])
animate('dispatch',[(1,dx,dy,low),(105,dx,dy,low),(124,dx,dy,bottom),(146,dx,dy,bottom),(167,dx,dy,low)])
animate('optics',[(f,line['scanner']+k*line['scanTravel'],4,z) for f,k in [(1,-1),(64,-1),(83,1),(105,-1)]])
for side in (-1,1):
    animate('port '+str(side),[(f,port,ey+side*(.26+channel['leafTravel']*k),low)
        for f,k in [(1,0),(265,0),(279,1),(302,1),(316,0)]])
sc.frame_set(64)
groups['sorting / indicatorLocked'].hide_viewport=True
groups['sorting / indicatorLocked'].hide_render=True
def asset_name(label):return label.replace(' ','').replace('-','_')
poses={asset_name(label):dict(room=o.users_collection[0].name.split(' / ')[0],
      at=[round(q,4) for q in (o.location.x,-o.location.y,o.location.z)]) for label,o in pieces.items()}
signals={'opticsPass':(.006,1,.115),'opticsReject':(1,.008,.003)}
variants={'optics':(lenses,signals),
          'cctv':(camera_lights,{'cctvLive':(1,.035,.005)}),
          'tally':(monitor_lights,{'tallyLive':(1,.035,.005)})}
for base,(_,states) in variants.items():
    for signal in states: poses[signal]=poses[base]
(out/'parts.json').write_text(json.dumps(poses,indent=2)+'\n')
for label,f in [('Intake',1),('Scan',83),('Split',167),('Hold 09',350)]:sc.timeline_markers.new(label,frame=f)

for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective='CAMERA'
        area.spaces.active.overlay.show_overlays=False
        area.spaces.active.shading.color_type='MATERIAL'
# The second wing shares the first wing's meshes and its single game sprite.
twin=bpy.data.objects.new('Turnstile / opposite wing',None)
twin.instance_type='COLLECTION'
twin.instance_collection=groups['sorting / turnArm']
twin.location.y=.36
sc.collection.objects.link(twin)
for key,col in groups.items():
    if key.startswith('vaultFront /'):
        col.hide_viewport=col.hide_render=True
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(out/'MEGATOWER-Sorting.blend'),compress=True)
if '--draft' in sys.argv:
    sc.cycles.samples=3
    sc.render.resolution_percentage=42
    sc.render.filepath=str(out/'draft.webp')
    bpy.ops.render.render(write_still=True)
elif '--overview' in sys.argv:
    sc.cycles.samples=8
    sc.render.filepath=str(out/'overview.webp')
    bpy.ops.render.render(write_still=True)
else:
    twin.hide_render=True
    storage='--storage' in sys.argv
    only=sys.argv[sys.argv.index('--deck')+1] if '--deck' in sys.argv else None
    exports={**rooms,'vaultFront':rooms['vault']}
    if only and only not in exports:raise ValueError(only)
    for id,room in exports.items():
        if '--moving' in sys.argv or (only and id!=only) or (storage and id!='vault'):continue
        frame(cams['vault' if id=='vaultFront' else id],room['camera'],plan['raster'])
        for key,col in groups.items(): col.hide_render=not key.startswith(id+' /') or key.split(' / ')[1] in pieces
        sc.cycles.samples=8
        render_room(out,id)
        sc.cycles.samples=4
        powers=[(o.data,o.data.energy) for o in sc.objects if o.type=='LIGHT']
        # Emergency circuit keeps a cool, broad floor wash. Only the
        # task lights go down to pilot intensity.
        for light,energy in powers:
            light.energy=energy*(.17 if light.type=='SPOT' else .42)
        sc.world.color=(.073,.143,.26)
        centre=(4,4) if id=='sorting' else (-1,-5.7)
        lamp((centre[0]+1,centre[1]+1,7),850 if id=='sorting' else 660,7.5,
             (.3,.59,1),(*centre,0))
        emergency=sc.collection.objects[-1]
        sc.render.filepath=str(out/(id+'Dark.webp'))
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(emergency,do_unlink=True)
        for light,energy in powers:light.energy=energy
        sc.world.color=ambient

    if only or '--floors' in sys.argv:sys.exit(0)
    for label,root in pieces.items():
        for key,col in groups.items():
            col.hide_render=key not in [root.users_collection[0].name,poses[asset_name(label)]['room']+' / lights']
        name=asset_name(label)
        if storage and name not in ('jaw_1','jaw1','carriage','requestLight'):continue
        if '--channel' in sys.argv and name not in ('port1','port_1','cover','dispatch','optics','cctv','tally','turnArm','indicator','indicatorLocked'): continue
        x,y,z=root.location
        frame(cams['sorting'],(x,-y,z+.6),(384,384))
        sc.cycles.samples=10
        render_room(out,name)
        if name in variants:
            lenses,signals=variants[name]
            # Keep the same geometry, depth and camera. Only the lenses change.
            idle=[lens.active_material for lens in lenses]
            for signal,color in signals.items():
                light=mat(signal,color,emit=4)
                for lens in lenses:
                    lens.material_slots[0].link='OBJECT'
                    lens.active_material=light
                render_room(out,signal)
            for lens,material in zip(lenses,idle):lens.active_material=material
    if storage or '--channel' in sys.argv:sys.exit(0)
    for key,col in groups.items():col.hide_render=key.startswith('vaultFront /')
    groups['sorting / indicatorLocked'].hide_render=True
    twin.hide_render=False
    frame(cam,[2,-.5,-.1],(2880,2688))
    sc.cycles.samples=8
    sc.render.filepath=str(out/'overview.webp')
    bpy.ops.render.render(write_still=True)
