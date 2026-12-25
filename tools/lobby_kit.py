"""Reusable public-floor modules, in Komachi grid coordinates."""
from komachi_kit import *

jade = mat('Enamel',pigment('187378'),.26,.36)
porcelain = mat('Enamel',pigment('c8c0a9'),.24,.39)
violet = mat('Transit',(.34,.13,1),.05,.26,3)
leaves = [mat('Plant',pigment(c),.05,.5) for c in ('26896c','649544','155357')]
rng = random.Random(144)

def bench(x,y,width,depth):
    # Heated slatted bench underneath a backlit vertical garden.
    mid=y+depth/2
    box(navy,x+.09,mid,1.81,.22,depth-.08,1.98)
    for i in range(3):
        v=y+.5+i*(depth-1)/2
        box(iron,x+.41,v,.31,.68,.14,.56)
        box(brass,x+.43,v,.08,.72,.18,.08)
        for k in range(3):
            z=1.04+k*.53
            box(jade,x+.275,v,z,.28,.96,.175)
            box(ice,x+.42,v,z-.07,.014,.85,.019)
            for _ in range(14):
                a=v+rng.uniform(-.39,.39)
                stem=oval(rng.choice(leaves),x+rng.uniform(.25,.39),a,z+.213,.048,.083,rng.uniform(.12,.276))
                stem.rotation_euler.x=rng.uniform(-1,1)
    for i in range(5): box(wood,x+.26+.144*i,mid,.63,.127,depth-.12,.111)
    for i in range(3): box(wood,x+.187,mid,.728+i*.124,.107,depth-.12,.107)
    box(honey,x+.89,mid,.54,.04,depth-.22,.026)
    box(glow,x+.31,mid,2.77,.074,depth-.11,.042)
    lamp((x+.87,mid,2.96),43,1.7,(.34,1,.71),(x+.11,mid,1.2))

def lockers(x,y,width,depth):
    box(iron,x+width/2,y+.395,1.31,width-.04,.78,2.62)
    for i in range(4):
        for j in range(4):
            a=x+width*(i+.5)/4
            z=.412+j*.56
            box(jade if (i+j)%3 else porcelain,a,y+.804,z,width/4-.028,.068,.529,.022)
            box(ink,a+.121,y+.847,z+.086,.131,.028,.079)
            box(mint if i!=j else warm,a+.143,y+.869,z+.086,.045,.02,.025)
            stamp(white if (i+j)%3 else ink,'%02d'%(13-4*j+i),a-.108,y+.844,z-.14,.116)
            for n in range(3): box(iron,a-.108,y+.841,z+.088+n*.032,.126,.012,.014)
    box(navy,x+width/2,y+.776,2.479,width,.15,.251)
    stamp(glow,'P A R C E L   /   1 6',x+width/2,y+.861,2.484,.149)
    box(ice,x+width/2,y+.83,.094,width-.1,.038,.018)

def lift(x,y,span):
    a=x+span/2
    box(iron,a,y+.034,2.721,span+.56,.207,.548)
    for s in (-1,1):
        u=a+s*span/2
        box(steel,u,y+.149,1.321,.187,.246,2.64,.028)
        box(honey,u,y+.279,1.335,.033,.02,2.33)
        box(ink,u,y+.244,.161,.196,.101,.322)
        box(brass,u,y+.273,.34,.197,.09,.047)
    box(ink,a,y+.166,2.72,span+.44,.279,.411)
    stamp(honey,'L I F T     /     A',a,y+.319,2.73,.251)
    box(ice,a,y+.267,2.493,1.84,.045,.035)
    box(ink,x-.294,y+.207,1.244,.299,.18,.675)
    box(mint,x-.294,y+.306,1.418,.178,.035,.16)
    for z in (1.088,1.19):pipe(brass,(x-.294,y+.31,z),(x-.294,y+.346,z),.039)
    for i in range(5):box(silver,a,y+.29+i*.069,.013,span-.1,.047,.021)
    lamp((a,y+.51,2.39),59,1.5,(1,.46,.104),(a,y+1.4,0))

def lift_panels(span):
    a=y=0
    for s in (-1,1):
        v=a+s*span*.224
        box(silver,v,y+.166,1.238,span*.442,.087,2.41,.016)
        box(navy,v,y+.212,1.29,.571,.021,1.74)
        box(steel,v,y+.228,1.25,.515,.015,1.565)
        for z in (.256,.326,2.29):box(iron,v,y+.218,z,.83,.03,.021)
        box(ice,a+.041*s,y+.226,1.22,.014,.031,2.33)
        for z in (1.19,1.396):
            pipe(honey,(a+.31*s,y+.255,z-.14),(a,y+.255,z+.016),.021)
