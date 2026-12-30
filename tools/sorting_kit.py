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

def deck(tiles,all_tiles,bridges,lift,rng):
    for x,y in tiles:
        box(ink,x,y,-.235,1,1,.36,0)
        box(rng.choice(floors),x,y,-.045,.989,.989,.09,.009)
        if (x,y) in bridges:
            box(iron,x,y,.005,.962,.96,.01,0)
            for i in range(8): box(silver,x,y-.41+.117*i,.018,.91,.06,.02,.004)
        if lift and abs(x-lift[0])<=1 and y>=lift[1]-1:
            box(navy,x,y,.01,.976,.976,.02)
            for i in range(9): box(iron,x-.44+.11*i,y,.025,.054,.907,.014,.002)
            if y==lift[1]-1: box(gold,x,y-.441,.044,.98,.098,.034)
        for s in [-1,1]: box(steel,x+.419*s,y+.43*s,.003,.055,.024,.005,0)
        for i in range(4):
            box(rng.choice([steel,*floors]),x+rng.uniform(-.35,.35),y+rng.uniform(-.38,.38),.003,
                rng.uniform(.03,.24),.009,.003,0,rng.uniform(-.34,.34))
        for dx,dy in [(1,0),(0,1),(-1,0),(0,-1)]:
            if (x+dx,y+dy) in all_tiles: continue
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

def desk(x,y,w):
    box(navy,x,y,.467,w-.04,.88,.91,.036)
    box(timber,x,y,.96,w,.95,.102,.024)
    for i in range(w):
        a=x+i-(w-1)/2
        for k in range(3):
            box(teal,a,y+.451,.24+k*.25,.86,.033,.23)
            box(silver,a,y+.481,.29+k*.25,.27,.046,.039)
        box(steel,a,y-.18,1.18,.126,.103,.38)
        box(ink,a,y-.176,1.47,.819,.16,.553,.028)
        box(blue,a,y-.082,1.47,.744,.04,.49)
        for k in range(5): box(mint if k!=2 else warm,a-.07,y-.054,1.6-k*.065,.56-.073*(k%3),.015,.026)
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
    for s in [-1,1]:
        box(orange,x,y+s*w/2,z+.43,.173,.145,.91)
        box(navy,x,y+s*w/2,z+.09,.227,.18,.18)
        box(glow,x+.09,y+s*w/2,z+.47,.026,.048,.574)
    box(ink,x,y,z+.98,.31,w+.22,.25)
    box(steel,x,y,z+1.12,.33,w+.24,.052)
    box(mint,x+.165,y,z+.98,.018,w-.08,.066)
    stamp(white,'ID',x,y+w/2+.116,z+.98,.135)
    lamp((x,y,z+.8),12,.51,(.31,.84,1),(x,y,z))

def shield(x,y):
    for dx in [-.46,.46]:
        for dy in [-.31,.31]:
            pipe(ink,(x+dx,y+dy-.08,.16),(x+dx,y+dy+.08,.16),.15)
    box(gold,x,y,.34,1.04,.92,.19)
    box(gold,x,y,1.07,.928,.82,1.27,.048)
    for sign_ in [-1,1]:
        box(iron,x+sign_*.35,y,1.074,.08,.882,1.34)
        box(steel,x+sign_*.465,y,1.05,.072,.16,1.3)
    box(ink,x,y,1.69,.99,.94,.1)
    for i in range(6): box(steel,x,y-.32+i*.13,1.755,.755,.08,.04)
    box(ink,x,y+.426,1.26,.621,.041,.456)
    stamp(cream,'07',x,y+.457,1.26,.32)
    for i in range(5): box(navy,x,y+.428,.611+i*.068,.488,.037,.041)
    box(mint,x,y+.464,1.517,.345,.033,.038)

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

def perimeter(tiles,all_tiles,bridges):
    for x,y in tiles:
        if (x,y) in bridges: continue
        for dx,dy in [(1,0),(0,1),(-1,0),(0,-1)]:
            if (x+dx,y+dy) in all_tiles: continue
            def bar(m,u,v,z,w,d,h):
                box(m,x+dx*v+dy*u,y+dy*v+dx*u,z,d if dx else w,w if dx else d,h)
            if dx+dy<0 and (x==-4 or y==-9): continue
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
