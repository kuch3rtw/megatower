"""Logistics modules for orthographic warehouse rooms. Coordinates are tile centres."""
from shift_scene import *

def panel(axis, line, first, last):
    def p(u,v,z):
        return (line+v,u,z) if axis=='x' else (u,line+v,z)
    def face(m,u,v,z,w,d,h,b=.012):
        return box(m,*p(u,v,z),*( (d,w) if axis=='x' else (w,d) ),h,b)
    width=last-first+1
    mid=(first+last)/2
    face(ink,mid,-.27,1.58,width+.05,.44,3.54)
    for i in range(first,last+1):
        face(blue,i,-.083,1.67,.982,.12,3.31)
        face(teal,i,-.03,.54,.961,.09,1.04)
        face(navy,i,.02,.1,.987,.09,.19)
        face(steel,i,.02,1.08,.994,.11,.064)
        for k in range(5): face(steel,i-.38+k*.19,-.014,2.13,.027,.039,1.92,.005)
        face(iron,i,-.232,3.38,.998,.72,.24)
        face(steel,i,-.23,3.51,.94,.658,.04)
        if i%2==0:
            face(ink,i,-.23,3.536,.76,.53,.024)
            for k in range(7): face(iron,i-.30+k*.1,-.23,3.56,.052,.45,.045)
    for u in (first-.41,last+.41):
        face(navy,u,.036,1.65,.18,.24,3.41)
        for h in (.28,1.1,3.12): face(silver,u,.16,h,.184,.054,.084)
        face(glow,u,.17,2.08,.04,.021,1.23)
    face(orange,mid,.13,3.37,width,.03,.046)
    for z in (3.05,3.19):
        pipe(silver,p(first-.46,.1,z),p(last+.46,.1,z),.045)
        for u in [first,mid,last]: pipe(iron,p(u-.05,.1,z),p(u+.05,.1,z),.067)

def lightbox(x,y,z,w,title,sub,paint=orange):
    box(navy,x,y,z,w,.16,1.07,.06)
    box(paint,x,y+.094,z,w-.1,.088,.98,.036)
    for k in [-1,1]: box(glow,x+k*(w/2-.121),y+.149,z,.032,.018,.75)
    stamp(white,title,x,y+.15,z+.086,.665)
    stamp(white,sub,x,y+.15,z-.317,min(.139,(w-.4)/len(sub)*1.48))

def deck(tiles,all_tiles,bridges,lift,rng,channel=()):
    for x,y in tiles:
        # Consume the same material variations even where rollers replace a plate.
        plate = box if (x,y) not in channel else lambda *args: None
        plate(ink,x,y,-.235,1,1,.36,0)
        plate(rng.choice(floors),x,y,-.045,.989,.989,.09,.009)
        if (x,y) in bridges:
            plate(iron,x,y,.005,.962,.96,.01,0)
            for i in range(8): plate(silver,x,y-.41+.117*i,.018,.91,.06,.02,.004)
        if lift and abs(x-lift[0])<=1 and y>=lift[1]-1:
            plate(navy,x,y,.01,.976,.976,.02)
            for i in range(9): plate(iron,x-.44+.11*i,y,.025,.054,.907,.014,.002)
            if y==lift[1]-1: plate(gold,x,y-.441,.044,.98,.098,.034)
        for s in [-1,1]: plate(steel,x+.419*s,y+.43*s,.003,.055,.024,.005,0)
        for i in range(4):
            plate(rng.choice([steel,*floors]),x+rng.uniform(-.35,.35),y+rng.uniform(-.38,.38),.003,
                rng.uniform(.03,.24),.009,.003,0,rng.uniform(-.34,.34))
        for dx,dy in [(1,0),(0,1),(-1,0),(0,-1)]:
            if (x+dx,y+dy) in all_tiles: continue
            if (x,y) in channel: continue
            def rim(m,u,v,z,w,d,h):
                return box(m,x+dx*v+dy*u,y+dy*v+dx*u,z,d if dx else w,w if dx else d,h)
            rim(navy,0,.49,-.56,.995,.11,1.05)
            rim(steel,0,.53,-.115,.997,.08,.08)
            rim(ink,0,.48,-1.14,1,.11,.16)
            if dx+dy<0: continue
            rim(blue,0,.56,-.612,.91,.06,.75)
            for k in range(3): rim(iron,0,.6,-.54-k*.135,.72,.049,.063)
            rim(glow if (x+y)%3==0 else silver,0,.599,-.32,.56,.05,.04)
            rim(gold if (x+y)%4==0 else steel,0,.57,-1.074,.985,.08,.083)
            rim(iron,-.46,.57,-.599,.083,.15,1.08)
            if (x,y) in bridges:
                rim(gold,0,.45,.083,1,.073,.092)
                rim(silver,-.42,.45,.32,.053,.058,.64)
                rim(steel,0,.45,.65,1,.052,.062)
            elif (x+y)%3==1:
                for s in [-1,1]: rim(gold,s*.25,.44,.026,.29,.085,.033)

def grate(x,y):
    box(iron,x,y,.023,.985,.984,.046)
    box(ink,x,y,.05,.88,.86,.032)
    for k in range(7): box(silver,x-.346+k*.115,y,.073,.067,.79,.048)
    for s in [-1,1]: box(mint,x,y+s*.455,.065,.51,.025,.03)

def desk(x,y,w,compact=False):
    box(navy,x,y,.467,w-.04,.88,.91,.036)
    box(timber,x,y,.96,w,.95,.102,.024)
    for i in range(w):
        a=x+i-(w-1)/2
        for k in range(3):
            box(teal,a,y+.451,.24+k*.25,.86,.033,.23)
            box(silver,a,y+.481,.29+k*.25,.27,.046,.039)
        z=1.35 if compact else 1.47
        box(steel,a,y-.18,1.12 if compact else 1.18,.126,.103,.25 if compact else .38)
        box(ink,a,y-.176,z,.819,.16,.49 if compact else .553,.028)
        box(blue,a,y-.082,z,.744,.04,.43 if compact else .49)
        for k in range(5): box(mint if k!=2 else warm,a-.07,y-.054,z+.13-k*.065,.56-.073*(k%3),.015,.026)
        box(ink,a,y+.213,1.043,.531,.239,.062)
        for j in range(3): box(steel,a,y+.14+j*.075,1.078,.49,.041,.013)
    pipe(cream,(x+w/2-.114,y+.24,1.02),(x+w/2-.114,y+.24,1.24),.078)
    pipe(ink,(x+w/2-.114,y+.24,1.24),(x+w/2-.114,y+.24,1.25),.061)
    cord(ink,[(x,y-.27,1.46),(x-.23,y-.48,.95),(x-.5,y-.49,.12)],.023)

def stool(x,y):
    for m,z,r,h in [(iron,.02,.317,.09),(silver,.11,.079,.443),(navy,.55,.336,.13),(orange,.67,.316,.085)]:
        pipe(m,(x,y,z),(x,y,z+h),r,32)

def rollers(a,b,z,accent,span=.85):
    # Recessed sections can be crossed by foot. Elevated sections need supports.
    x,y=a
    dx,dy=b[0]-x,b[1]-y
    length=math.hypot(dx,dy)
    assert length
    def point(u,v,h):
        return x+dx*u/length+dy*v/length,y+dy*u/length-dx*v/length,h
    def slab(m,u,v,h,w,d,t):
        box(m,*point(u,v,h),w,d,t,.008,rot=-math.atan2(dy,dx))
    slab(iron,length/2,0,z-.151,length,span,.14)
    n=round(length*7)
    for j in range(n):
        u=(j+.5)*length/n
        pipe(silver,point(u,-span/2,z-.063),point(u,span/2,z-.063),.062,12)
    for side in (-1,1):
        v=side*span/2
        slab(teal,length/2,v,z-.118,length,.109,.233)
        slab(accent,length/2,v,z+.011,length,.072,.022)
        for j in range(round(length)):
            u=(j+.5)*length/round(length)
            slab(navy,u,v,z-.074,.1,.14,.196)
            slab(mint if accent==teal else warm,u,v,z+.032,.079,.076,.025)
            if z>.75: continue
            slab(iron,u,v,z-.31,.11,.09,.31)

def sorter(x,y,z,w):
    # Twin guides carry a transverse optical reader over the inspection bay.
    for side in (-1,1):
        edge=y+side*(w/2+.055)
        box(navy,x,edge,z+.45,.29,.145,.94)
        box(orange,x,edge,z+.43,.215,.177,.66)
        box(ink,x,edge,z+.1,.33,.2,.2)
        box(glow,x+.116,edge,z+.47,.026,.072,.46)
        box(iron,x,edge,z+.92,.92,.16,.17)
        box(silver,x,edge,z+1.02,.85,.051,.056)
        for end in (-1,1):
            box(gold,x+end*.405,edge,z+1,.085,.17,.19)
    stamp(white,'ID',x,y+w/2+.152,z+.52,.16)
    lamp((x,y,z+.8),12,.51,(.31,.84,1),(x,y,z))

def scan_head(x,y,z,w):
    box(ink,x,y,z+1.12,.285,w+.37,.158)
    box(orange,x,y,z+1.211,.299,w+.24,.055)
    for k in range(-3,4):
        box(iron,x,y+k*.09,z+1.25,.214,.045,.03)
    box(teal,x,y,z+.97,.236,w-.12,.17)
    lenses=[box(glow,x+.124,y,z+.94,.034,w-.19,.078),
            box(glow,x+.146,y,z+1.126,.04,w+.08,.098)]
    for side in (-1,1):
        edge=y+side*(w/2+.17)
        box(navy,x,edge,z+1.04,.265,.085,.27)
        lenses.append(box(mint,x,edge+side*.046,z+1.04,.19,.02,.098))
    return lenses

def surveillance_camera(x,y,z):
    # Short bracket from the top of the dispatch window.
    box(steel,x,y-.42,z-.16,.099,.098,.35)
    box(steel,x+.096,y-.371,z-.287,.285,.082,.084)
    box(navy,x+.202,y-.371,z-.287,.103,.154,.105)
    box(gold,x,y-.42,z-.21,.153,.151,.078)
    box(navy,x,y-.26,z+.064,.41,.52,.313,.034)
    box(steel,x,y-.265,z+.21,.47,.59,.07)
    box(cream,x,y-.4,z+.25,.45,.24,.055)
    box(iron,x,y+.002,z+.06,.36,.065,.258)
    pipe(ink,(x,y+.01,z+.065),(x,y+.096,z+.015),.124,16)
    pipe(steel,(x,y+.092,z+.02),(x,y+.119,z+.004),.099,16)
    pipe(blue,(x,y+.118,z+.005),(x,y+.128,z),.075,16)
    return [box(ink,x,y-.1,z+.26,.409,.18,.04),
            box(ink,x,y+.038,z+.185,.35,.035,.068),
            box(ink,x+.21,y-.223,z+.111,.027,.4,.136)]

def monitor_tally(x,y,z):
    box(iron,x,y,z+.065,.64,.18,.13)
    return [box(ink,x,y+.096,z+.072,.53,.027,.086),
            box(ink,x,y,z+.136,.53,.11,.016)]

def dispatch_shaft(x,y,z,depth):
    # Leave the top open and the incoming edge flush with the conveyor.
    for side in (-1,1):
        edge=y+side*.565
        box(navy,x,edge,z-depth/2,1.19,.114,depth+.15)
        box(teal,x,edge,z+.044,1.2,.138,.101)
        for u in (-.48,.48):
            box(steel,x+u,edge,z-depth/2,.095,.16,depth+.19)
    box(iron,x+.55,y,z-depth/2,.14,1.08,depth+.13)
    box(ink,x,y,z-depth,1.12,1.09,.12)
    box(orange,x+.55,y,z+.14,.14,1.14,.19)
    box(mint,x+.55,y,z+.243,.08,.71,.025)
    box(teal,x,y+.634,z-.42,.72,.043,.55)
    stamp(white,'12',x,y+.662,z-.42,.37)
    for i in range(4):
        box(iron,x,y+.632,z-.83-i*.109,.8,.046,.054)

def dispatch_post(rect,gate,lens):
    a,b,c,d=rect
    x,y=gate
    # Open waist-height perimeter with a badge reader and two sliding arms.
    for u in (a-.42,a+.5,b+.42):
        box(steel,u,c-.43,.39,.066,.059,.78)
    for h in (.28,.75):
        box(iron,(a+b)/2,c-.43,h,b-a+.93,.067,.067)
    for h,m in [(.21,navy),(.46,teal),(.505,silver)]:
        box(m,(a+b)/2,d+.43,h,2,.116,.42 if h==.21 else .04)
    stamp(cream,'OPS  /  02',(a+b)/2,d+.503,.221,.143)
    for sign in (-1,1):
        v=y+sign*.414
        box(navy,x,v,.5,.53,.172,1,.028)
        box(steel,x,v,.995,.57,.204,.095,.023)
        box(gold,x,v,.748,.546,.187,.116)
        box(ink,x+.13,v,1.055,.186,.166,.057,.01)
        box(mint,x+.132,v,1.089,.127,.106,.019)
        box(mint,x+.273,v,.566,.023,.081,.21)
    # Keep the camera on its own mast behind the rail.
    u,v,z=lens
    pipe(iron,(u-.21,v+.032,.1),(u-.21,v+.032,z-.25),.047)
    box(steel,u-.21,v+.032,.55,.129,.143,.28)
    box(gold,u-.21,v+.032,1.76,.11,.11,.1)

def turnstile_arm(x,y,z):
    box(gold,x,y,z,.063,.355,.129,.018)
    for j in (-1,1):box(ink,x+.033,y+j*.079,z,.013,.067,.115,.003)
    box(warm,x,y,z+.065,.059,.31,.013)

def generator(x,y):
    # Low motor and an end-mounted reset box on the side of the service walk.
    box(navy,x,y,.164,.968,.89,.316,.044)
    box(gold,x,y,.326,.943,.862,.051)
    pipe(iron,(x-.37,y,.69),(x+.29,y,.69),.342,32)
    for i in range(8):
        u=x-.32+i*.069
        pipe(teal,(u,y,.69),(u+.043,y,.69),.368,24)
    box(steel,x+.34,y,.68,.263,.771,.739,.04)
    box(ink,x+.483,y,.69,.038,.59,.53)
    box(orange,x+.522,y,.72,.07,.217,.198)
    box(warm,x+.376,y,1.074,.146,.431,.039)
    for u in (-.43,.46):
        pipe(gold,(x+u,y+.398,.31),(x+u,y+.398,1.13),.033)
        pipe(gold,(x+u,y+.398,1.13),(x+u,y-.395,1.13),.033)
        pipe(gold,(x+u,y-.395,1.13),(x+u,y-.395,.31),.033)
    stamp(cream,'PWR',x,y+.461,.17,.154)
    cord(ink,[(x-.37,y+.22,.81),(x-.43,y+.452,.42),(x-.29,y+.441,.14)],.031)

def breaker(x,y,disconnect):
    # Junction box and a separate, reachable isolator on the adjacent rail.
    u,v=disconnect
    box(navy,x,y,.294,.927,.813,.586,.032)
    box(steel,x,y,.617,.952,.845,.074,.02)
    for i in range(5):box(ink,x-.32+i*.16,y,.667,.064,.66,.032)
    for h in (.24,.39):box(teal,x,y+.418,h,.754,.033,.062)
    for dx in (-.29,.29):
        pipe(steel,(u+dx,v,.04),(u+dx,v,1.32),.041)
    for j in range(2):
        cord(ink,[(x-.33,y-.18+j*.1,.5),(x-.58,y-.2+j*.1,.31),(u+.2,v+.08+j*.08,.37),(u+.2,v,.81)],.032)
    box(iron,u,v,1.145,.863,.309,1.081,.061)
    box(gold,u,v+.142,1.146,.793,.129,1.015,.035)
    box(ink,u,v+.219,1.133,.562,.054,.614,.012)
    box(iron,u,v+.225,1.529,.581,.04,.143)
    stamp(cream,'LUX',u,v+.25,1.532,.139)
    for dx in (-.335,.335):
        for h in (.73,1.56):
            pipe(steel,(u+dx,v+.203,h),(u+dx,v+.238,h),.028)
    for k in range(4):box(ink,u-.27+k*.18,v+.212,.72,.085,.014,.101)
    box(steel,u,v,1.702,.917,.41,.068,.018)

def breaker_signal(x,y,locked):
    h=.966 if locked else 1.314
    lamp=mat('Disconnect tripped',(1,.012,.003),emit=4) if locked else warm
    for u in (-.163,.163):
        pipe(steel,(x+u,y+.25,1.13),(x+u,y+.388,h),.046)
    grip=mat('Disconnect / insulated grip',(1,.072,.009),rough=.29,emit=.58)
    pipe(grip,(x-.316,y+.399,h),(x+.316,y+.399,h),.092,24)
    for u in (-.244,.244):
        pipe(ink,(x+u-.026,y+.399,h),(x+u+.026,y+.399,h),.096,24)
    edge=mat('Disconnect / enamel lip',(1,.48,.012),rough=.32,emit=.42)
    for u in (-.351,.351):
        box(edge,x+u,y+.22,1.151,.066,.034,.912,.009)
    box(lamp,x,y+.229,1.705,.685,.055,.047)
    # A lightning bolt on the outward side remains visible from the lift.
    box(ink,x+.442,y+.012,1.225,.046,.362,.693,.012)
    zigzag=[(-.072,.246),(.077,-.012),(-.071,.009),(.066,-.226)]
    for (u,z),(v,w) in zip(zigzag,zigzag[1:]):
        pipe(lamp,(x+.472,y+u,1.225+z),(x+.472,y+v,1.225+w),.026)
    if locked:
        for i in (-1,1):
            pipe(lamp,(x-.102,y+.266,1.307-i*.083),(x+.102,y+.266,1.307+i*.083),.019)

def release_panel(x,y):
    box(steel,x,y,.97,.45,.21,.53,.028)
    box(gold,x,y+.11,1.03,.42,.05,.34,.018)
    box(ink,x,y+.14,1.05,.34,.03,.24,.012)
    pipe(mint,(x,y+.15,1.05),(x,y+.2,1.05),.09,24)
    box(mint,x,y,1.25,.25,.084,.029)


def briefcase(x,y,z):
    # Warehouse K-17 shell, dimensions and fittings from the Shift cargo export.
    box(gold,x,y,z+.24,.86,.61,.48,.055)
    box(ink,x,y,z+.26,.88,.62,.08)
    for a in [-.26,.26]:
        box(ink,x+a,y,z+.24,.074,.64,.51)
        box(silver,x+a,y+.32,z+.282,.088,.034,.127)
    box(mint,x,y+.339,z+.27,.25,.02,.055)
    stamp(ink,'K - 17',x+.438,y+.02,z+.369,.109,True)
    for a in [-.392,.392]:
        for b in [-.27,.27]:
            box(iron,x+a,y+b,z+.46,.106,.11,.094,.021)
            box(steel,x+a,y+b,z+.05,.106,.11,.095,.017)
    box(iron,x,y-.157,z+.484,.295,.084,.013)
    for j in range(7): box(white,x-.114+j*.039,y-.157,z+.496,.014,.061,.007,.001)
    pipe(ink,(x-.15,y,z+.54),(x+.15,y,z+.54),.036)

def trestle(x,y):
    # Recessed posts and illuminated pipe galleries below the walking surface.
    box(ink,x,y,-2.04,.62,.62,1.98)
    for dx in [-.29,.29]:
        for dy in [-.29,.29]:
            box(iron,x+dx,y+dy,-2.15,.095,.095,2.24)
    for h in [-1.34,-2.12,-2.98]:
        box(teal,x,y,h,.74,.74,.123)
        box(silver,x,y,h+.063,.75,.75,.035)
    box(glow,x+.321,y,-1.7,.023,.077,.49)

def perimeter(tiles,all_tiles,bridges,opening=None,channel=()):
    for x,y in tiles:
        if (x,y) in bridges: continue
        for dx,dy in [(1,0),(0,1),(-1,0),(0,-1)]:
            if (x+dx,y+dy) in all_tiles: continue
            def bar(m,u,v,z,w,d,h):
                box(m,x+dx*v+dy*u,y+dy*v+dx*u,z,d if dx else w,w if dx else d,h)
            if dx+dy<0 and (x==-4 or y==-9): continue
            if (x+dx*.5,y+dy*.5)==opening or (x,y) in channel: continue
            bar(steel,0,.47,.29,.052,.054,.59)
            for z in [.21,.59]:bar(iron,0,.47,z,1.01,.047,.046)
            bar(silver,0,.47,.62,1,.036,.014)
            bar(mint,0,.475,.577,.13,.06,.034)
            if dx+dy<0: continue
            bar(ink,0,.52,-1.29,.998,.23,.26)
            for z,m in [(-1.28,orange),(-1.45,brass)]:
                bar(m,0,.61,z,1,.103,.096)
                bar(iron,.36,.61,z,.073,.135,.134)
            if (x+y)%3==0:bar(warm,0,.67,-1.28,.41,.026,.057)

def deck_finish(material, variant):
    """Clean pressed steel. The inset follows each plate in object space."""
    nodes=material.node_tree.nodes
    link=material.node_tree.links.new
    shader=nodes.get('Principled BSDF').inputs
    def calc(op,a,b=0):
        node=nodes.new('ShaderNodeMath')
        node.operation=op
        for i,v in enumerate((a,b)):
            if isinstance(v,(float,int)):node.inputs[i].default_value=v
            else:link(v,node.inputs[i])
        return node.outputs[0]
    uv=nodes.new('ShaderNodeTexCoord').outputs['Object']
    axes=nodes.new('ShaderNodeSeparateXYZ')
    link(uv,axes.inputs[0])
    x,y=[calc('ABSOLUTE',v) for v in axes.outputs[:2]]
    # Clip the four corners around the existing fasteners.
    edge=calc('MAXIMUM',calc('MAXIMUM',x,y),calc('SUBTRACT',calc('ADD',x,y),.347))
    base=pigment(['657682','606e79','697985'][variant])
    tint=nodes.new('ShaderNodeValToRGB')
    ramp=tint.color_ramp
    ramp.interpolation='CONSTANT'
    ramp.elements.remove(ramp.elements[1])
    for t,k in [(0,1),(.411,1.42),(.425,.38),(.444,.76),(.479,.32)]:
        el=ramp.elements.new(t) if t else ramp.elements[0]
        el.color=tuple(v*k for v in base)+(1,)
    link(edge,tint.inputs[0])
    color=tint.outputs[0]
    if variant==1:
        # A pair of narrow recessed lifting slots on service panels.
        slot=calc('MULTIPLY',calc('LESS_THAN',x,.135),
                  calc('LESS_THAN',calc('ABSOLUTE',calc('SUBTRACT',y,.324)),.019))
        mix=nodes.new('ShaderNodeMixRGB')
        link(slot,mix.inputs[0])
        link(color,mix.inputs[1])
        mix.inputs[2].default_value=(.022,.038,.06,1)
        color=mix.outputs[0]
    link(color,shader['Base Color'])
    shader['Metallic'].default_value=.31
    # A fine, directional reflection instead of mottled pigment.
    stretch=nodes.new('ShaderNodeVectorMath')
    stretch.operation='MULTIPLY'
    stretch.inputs[1].default_value=(2,54,1)
    link(uv,stretch.inputs[0])
    brush=nodes.new('ShaderNodeTexNoise')
    brush.inputs['Scale'].default_value=1
    brush.inputs['Detail'].default_value=2
    link(stretch.outputs[0],brush.inputs[0])
    link(calc('ADD',.34,calc('MULTIPLY',brush.outputs[0],.17)),shader['Roughness'])
    for wire in list(shader['Normal'].links):material.node_tree.links.remove(wire)

def mill_finish(material):
    """World-space rolling marks and broken patches of worn coating."""
    tree=material.node_tree
    nodes,link=tree.nodes,tree.links.new
    shader=nodes.get('Principled BSDF').inputs
    coords=nodes.new('ShaderNodeNewGeometry')
    def grain(freq,aspect):
        axis=nodes.new('ShaderNodeVectorMath')
        axis.operation='MULTIPLY'
        axis.inputs[1].default_value=aspect
        link(coords.outputs['Position'],axis.inputs[0])
        noise=nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=freq
        noise.inputs['Detail'].default_value=5
        noise.inputs['Roughness'].default_value=.69
        link(axis.outputs[0],noise.inputs[0])
        return noise.outputs[0]
    patches=grain(3.4,(1,.68,1.3))
    brush=grain(29,(.12,1,.41))
    ramp=nodes.new('ShaderNodeValToRGB')
    base=shader['Base Color'].default_value[:3]
    for e,t,scale in zip(ramp.color_ramp.elements,(.37,.64),(.51,1.19)):
        e.position=t
        e.color=tuple(v*scale for v in base)+(1,)
    link(patches,ramp.inputs[0])
    link(ramp.outputs[0],shader['Base Color'])
    gloss=nodes.new('ShaderNodeMapRange')
    for i,value in enumerate([.33,.68,.22,.59]):gloss.inputs[i+1].default_value=value
    link(patches,gloss.inputs[0])
    link(gloss.outputs[0],shader['Roughness'])
    bump=nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.28
    bump.inputs['Distance'].default_value=.006
    link(brush,bump.inputs['Height'])
    link(bump.outputs[0],shader['Normal'])

def work_pool(pos,target,power,color,angle):
    data=bpy.data.lights.new('Task beam','SPOT')
    light=bpy.data.objects.new('Task beam',data)
    sc.collection.objects.link(light)
    light.location=(pos[0],-pos[1],pos[2])
    light.rotation_euler=(Vector((target[0],-target[1],target[2]))-light.location).to_track_quat('-Z','Y').to_euler()
    data.energy,data.color=power,color
    data.spot_size=math.radians(angle)
    data.spot_blend=.77
    data.shadow_soft_size=.28


def channel_cover(x,y,horizontal,window=False):
    # The walking surface stays at z=0. Clear inspection panes are tinted in-game.
    def strip(m,u,v,z,length,width,height):
        if horizontal:
            box(m,x+u,y+v,z,length,width,height,.004)
        else:
            box(m,x+v,y+u,z,width,length,height,.004)
    for side in (-1,1):
        strip(steel,0,side*.466,-.039,1,.063,.078)
        strip(teal,side*.478,0,-.026,.041,.88,.052)
        if window: continue
        strip(iron,0,side*.45,-.14,.99,.032,.17)
    if not window:
        for i in (-1,0,1):
            strip(steel,i*.244,0,-.016,.031,.89,.032)

def scanner_guard(first,reader,y,z,w):
    # Cage ahead of the scanner. The service window beyond it opens separately.
    left=first-.47
    for side in (-1,1):
        edge=y+side*(w/2+.033)
        for h in (.18,.54,.81):
            box(iron,(left+reader)/2,edge,z+h,reader-left,.04,.046)
        for x in (left,left+.93,reader-.85):
            box(teal,x,edge,z+.42,.053,.057,.83)
            box(steel,x,y,z+.84,.058,w+.11,.043)
        box(gold,(left+reader)/2,edge,z+.79,reader-left,.059,.038)
    box(iron,left,y,z+.4,.06,w,.046)
