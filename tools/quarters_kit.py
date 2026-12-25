"""Reusable furnishings for Ren's living space, in Komachi grid coordinates."""
from shift_scene import *
from komachi_kit import furniture, seat_heights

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

def place(plan,name,before,x,depth=1):
    f=plan['fixtures'][name]
    parts=set(sc.objects)-before
    root=bpy.data.objects.new(name,None)
    sc.collection.objects.link(root)
    root.location=(f['x']-x,-f['y'],0)
    root.scale=(1,f['depth']/depth,1)
    for part in parts: part.parent=root

def bunk(plan):
    before=set(sc.objects)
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
    place(plan,'bunk',before,0,3.32)

def desk(plan,rng):
    before=set(sc.objects)
    # Desk, shallow steel drawers, wired keyboard, field notes, tea and terminal.
    box(pine,2.62,.51,.905,2.37,.92,.103,.025)
    for x in (1.55,3.72):
        for y in (.16,.85): box(iron,x,y,.445,.087,.087,.89)
    box(navy,3.39,.475,.456,.655,.76,.8,.034)
    for z in (.21,.455,.7):
        box(blue,3.39,.869,z,.61,.039,.216)
        box(silver,3.39,.902,z,.255,.048,.03)
    for i in range(6):
        box([rust,navy,cream,teal][i%4],1.61+i*.078,.39,1.136,.069,.29,.29+.022*i)
        box(paper,1.61+i*.078,.539,1.14,.043,.01,.093)
    box(iron,2.5,.33,.978,.42,.266,.04)
    box(steel,2.5,.29,1.14,.116,.092,.32)
    box(ink,2.5,.288,1.39,.953,.126,.52,.034)
    box(glass,2.5,.356,1.39,.895,.015,.46)
    stamp(aqua,'K-17',2.28,.369,1.435,.14)
    for i in range(6):
        box(aqua if i%3 else mint,2.719,.369,1.555-i*.048,.21+rng.random()*.114,.006,.012)
    for x in range(11):box(mint,2.17+x*.022,.369,1.267,.012,.006,.051)
    box(ink,2.5,.754,.978,.737,.242,.043)
    for i in range(13):
        for j in range(4):box(steel if j else teal,2.17+i*.055,.67+j*.053,1.009,.048,.044,.023,.005)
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

    place(plan,'desk',before,1)

def locker(plan):
    x=plan['fixtures']['safe']['x']+.82
    # Hollow case with recessed shelves and the last of Ren's cash.
    box(ink,x,.22,.56,.91,.16,1.08)
    for i in (-1,1):
        box(navy,x+i*.416,.572,.56,.092,.82,1.07,.024)
        box(teal,x+i*.416,.975,.56,.09,.028,1,.009)
        box(navy,x,.57,.56+i*.485,.93,.87,.13,.025)
    box(steel,x,.613,.55,.749,.668,.042)
    for j in range(3):
        box(cream,x-.124,.72,.605+j*.05,.37,.22,.05,.009,-.09)
        box(gold,x-.124,.72,.608+j*.05,.095,.23,.053,.005,-.09)
    box(rust,x+.04,.67,.26,.56,.44,.28,.036)
    box(brass,x+.04,.899,.292,.112,.018,.062)
    box(aqua,x,.946,.975,.59,.029,.012)
    lamp((x,.843,.925),2,.35,(.2,.9,1),(x,.66,.48))

def locker_leaf():
    box(teal,-.403,0,0,.81,.072,.896,.029)
    box(iron,-.403,.046,0,.7,.033,.785)
    box(steel,-.403,.068,0,.61,.028,.68)
    stamp(white,'R / 07',-.403,.087,.22,.115)
    box(ink,-.403,.094,.035,.498,.038,.158)
    for i in range(4):box(mint if i==0 else silver,-.54+i*.09,.119,.039,.049,.015,.048)
    for i in range(4):box(ink,-.403,.09,-.255+i*.04,.42,.018,.018)
    for z in (-.31,.31):can(brass,0,0,z-.06,.04,.12)
    box(iron,-.4,-.038,0,.55,.04,.62)

def low_stool(spec):
    before=set(sc.objects)
    furniture('stool',-.5,-.5,0)
    k=spec['radius']/.44
    for part in set(sc.objects)-before:
        part.scale=(k,k,spec['height']/seat_heights['stool'])
        part.location.z*=part.scale.z
