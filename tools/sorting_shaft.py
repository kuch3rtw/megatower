"""Non-playable lift well behind both platforms, in the same Shift projection."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from sorting_kit import *

plan=json.loads(Path('src/pages/shift/sorting/layout.json').read_text())
out=Path(sys.argv[sys.argv.index('--out')+1] if '--out' in sys.argv else '/tmp/megastack-sorting-restored')
out.mkdir(exist_ok=True,parents=True)
sc.name='District 12 / freight well'
sc.world.color=(.045,.085,.16)
sc.render.film_transparent=False
sc.cycles.samples=6
sc.cycles.max_bounces=2
well=plan['shaft']
sc.render.resolution_x=sc.render.resolution_y=well['size']
sc.render.image_settings.quality=93
x,y,z=well['camera']
cam.location=Vector((x,-y,z))+direction*48
cam.data.ortho_scale=well['size']/(well['scale']*96*math.sqrt(2))
cold=mat('Maintenance strip',(.1,.49,.8),.2,.36,.83)
pilot=mat('Relay',(.98,.16,.022),.2,.42,.94)
oxide=mat('Steam main',(.225,.052,.016),.55,.47)
for m in (steel,navy,iron,oxide):mill_finish(m)
# Two perpendicular service walls, receding below the playable floors.
for side in range(2):
    def at(u,d,z):
        return (-12+d,-14+u,z) if side else (-12+u,-14+d,z)
    def plate(m,u,d,z,w,t,h):
        box(m,*at(u,d,z),*( (t,w) if side else (w,t) ),h,0)
    def beam(m,u,d,a,v,b,r):
        pipe(m,at(u,d,a),at(v,d,b),r,8)
    plate(navy,15,-.44,-12,32,.6,55)
    for k in range(10):
        u=1.5+3*k
        plate(iron,u-1.5,.15,-12,.34,.61,52)
        plate(steel,u-1.5,.48,-12,.18,.07,52)
        for j in range(5):
            plate(blue if j%2 else ink,u-1+j*.5,0,-12,.445,.11,52)
        for j,m in enumerate([iron,oxide if k%3==1 else steel,iron]):
            beam(m,u+.4+j*.27,.33,-38,u+.4+j*.27,14,.095+.025*(j==1))
        for level in range(8):
            z=9-level*6.4
            plate(steel,u,.27,z,3,.65,.32)
            plate(ink,u,.43,z+.45,2.93,1,.46)
            plate(iron,u,.34,z-2.6,2.84,.22,.185)
            for h in (z-.62,z-3.1,z-5.3):
                plate(steel,u+.66,.48,h,.98,.14,.12)
            if (level+k+side)%3==1:
                for j in range(6):plate(iron,u-.6,.13,z-1-j*.21,1.02,.16,.126)
                plate(cold,u-.6,.23,z-1.03,.86,.06,.052)
            if k%3==0:
                beam(steel,u-1.28,.6,z-.16,u+1.28,z-2.53,.084)
                beam(steel,u+1.28,.6,z-2.77,u-1.28,z-5.7,.084)
            elif (level+k)%2==0:
                plate(cold,u-1.45,.56,z-1.56,.058,.06,1.62)
            if level%2:
                plate(steel,u,1,z+.61,3,1.6,.15)
                for j in range(4):plate(iron,u-1.48+.75*j,1.73,z+1,.05,.05,.84)
                for h in (.99,1.4):plate(steel,u,1.73,z+h,3,.056,.055)
                if k%3==side:plate(pilot,u,1.81,z+.47,.52,.06,.076)
            if k%3==1 and level in (1,3,5):
                lamp(at(u,2,z+.18),54,1.45,(.14,.55,1),at(u,.2,z-2))
    for u in (4.4,11.4,18.3):
        for j in range(3):beam(ink,u+j*.105,2.7,-38,u+j*.105,14,.038)
    lamp(at(11,7,3),1120,9,(.14,.44,.91),at(10,0,-9))
    lamp(at(8,6,-14),650,7,(.1,.35,.74),at(8,0,-19))
# Continue the existing columns from their last flange without adding
# silhouettes to the playable colour or depth passes.
for x,y in plan['supports']:
    box(ink,x,y,-14,.6,.6,22,0)
    for dx in (-.29,.29):
        for dy in (-.29,.29):box(iron,x+dx,y+dy,-14,.092,.092,22,0)
    for j in range(11):
        z=-3.13-j*2
        box(navy,x,y,z,.72,.72,.18)
        box(steel,x,y,z+.08,.73,.73,.034)
        if j%3==0:
            box(cold,x+.34,y,z-.62,.024,.062,.64)
            box(steel,x,y+.34,z-.69,.074,.08,1.22)
    pipe(oxide,(x-.19,y+.34,-3.14),(x-.19,y+.34,-25),.049)
lamp((4,9,-2.5),300,5,(.22,.55,1),(3,7,-6))
lamp((8,11,-2),208,3,(1,.24,.055),(9,9,-5))
lamp((-1,-1,-1),140,4,(.17,.54,1),(-3,-3,-5))
sc.render.filepath=str(out/'shaft.webp')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'MEGATOWER-Shaft.blend'),compress=True)
bpy.ops.render.render(write_still=True)
