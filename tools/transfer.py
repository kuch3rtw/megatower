"""Public cabin, sliding leaves and the service landing below the warehouse."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from lobby_kit import *

plan=json.loads(Path('src/pages/home/transfer.json').read_text())
out=Path('/tmp/komachi-stage')
out.mkdir(exist_ok=True)
sc.world.color=(.088,.14,.22)
sc.cycles.samples=14

def export(name,w,h,cx,cy,cz):
    sc.render.resolution_x,sc.render.resolution_y=w,h
    cam.data.ortho_scale=max(w,h)/(128*math.sqrt(2))
    cam.location=Vector((cx,-cy,cz))+direction*40
    render_room(out,name)
    for o in list(sc.objects):
        if o!=cam: bpy.data.objects.remove(o,do_unlink=True)

def finish(name,cols,rows):
    w,h=192+(cols+rows)*128,623+(cols+rows)*64
    lamp((cols*.66,rows+.9,4.9),228,3.8,(.56,.74,1),(cols/2,rows/2,.7))
    lamp((cols+.9,1,3.41),96,2,(1,.68,.44),(cols/2,1,.6))
    export(name,w,h,cols/2,rows/2,(527+64*(cols+rows)/2-h/2)/156.76734)

def deck(w,d,metal):
    box(ink,w/2,d/2,-.25,w,d,.46,.033)
    for i in range(w):
        for j in range(d):
            box(metal,i+.5,j+.5,-.057,.994,.994,.114,.015)
            for x in (.06,.94):
                for y in (.06,.94): drum(steel,i+x,j+y,0,.022,.005)
        box(iron,i+.5,d,-.242,.992,.073,.414)
        box(navy,i+.5,d+.041,-.242,.892,.028,.327)
        box(ice,i+.5,d+.065,-.145,.642,.013,.024)
        for z in (-.26,-.33):box(ink,i+.5,d+.064,z,.688,.022,.026)
    for j in range(d):
        box(iron,w,j+.5,-.24,.058,.978,.414)
        box(brass,w+.031,j+.5,-.165,.028,.76,.032)

door=plan['doors']
lift_panels(plan['cabin']['columns'])
lamp((1,2.41,3.7),185,3,(.52,.83,1),(0,0,1.5))
lamp((-1,1,1.77),21,1,(1,.55,.31),(0,0,1.3))
export('liftLeaves',door['width'],door['height'],0,0,(door['pivot'][1]-door['height']/2)/156.76734)

w,d=[plan['cabin'][k] for k in ('columns','rows')]
deck(w,d,jade)
for face in (False,True):
    def wall(m,x,y,z,a,b,c):
        if face:box(m,y,x,z,b,a,c)
        else:box(m,x,y,z,a,b,c)
    wall(navy,1,-.06,1.49,2.04,.17,3)
    for i in range(4):
        u=.25+i*.5
        wall(steel,u,.036,1.48,.475,.052,2.78)
        wall(jade,u,.076,.57,.45,.045,.926)
        for j in range(4):wall(ink,u,.071,2.52+j*.071,.29,.03,.021)
    for z in (.17,1.11,2.91):wall(brass,1,.09,z,1.98,.084,.049)
    wall(ink,1,.133,2.388,1.96,.14,.168)
    wall(honey,1,.179,2.315,1.8,.088,.054)
    wall(silver,1,.195,1.014,1.8,.079,.081)
    for x in (.105,1.89):
        wall(iron,x,.064,1.5,.124,.196,3.03)
        wall(ice,x,.171,1.573,.024,.021,2.523)
        wall(brass,x,.13,1.01,.058,.19,.076)
    wall(ink,1,.013,3,2.077,.265,.122)
    wall(ice,1,.15,3,1.75,.02,.025)
box(ink,1,.09,1.74,1.27,.09,.74,.032)
stamp(honey,'A',.66,.15,1.73,.522)
stamp(white,'KOMACHI',1.22,.15,1.82,.124)
stamp(ice,'E A S T',1.22,.15,1.595,.117)
box(ink,.117,1.31,1.635,.152,.615,1)
stamp(ice,'A',.204,1.31,1.92,.201,True)
for i in range(2):
    for j in range(3):pipe(honey if j==1 else silver,(.18,1.21+.19*i,1.31+j*.153),(.216,1.21+.19*i,1.31+j*.153),.047)
for i in range(6):box(brass,1,1.71+i*.051,.015,1.83,.026,.008)
lamp((.88,.5,2.36),39,1.08,(1,.38,.09),(1.2,1.18,.2))
finish('liftCabin',w,d)

room=plan['landing']
w,d=room['columns'],room['rows']
deck(w,d,mat('Deck',pigment('34495b'),.51,.34,grain=True))
lift(**room['lift'])
for i in range(w):
    if room['lift']['x']<=i<room['lift']['x']+room['lift']['span']:continue
    box(navy,i+.5,-.092,1.5,.993,.195,3)
    box(steel,i+.5,.017,1.47,.916,.039,2.7)
    for z in (.12,.92,2.85):box(iron,i+.5,.047,z,.99,.085,.081)
for j in range(d):
    box(iron,-.098,j+.5,1.5,.2,.99,3)
    box(steel,.014,j+.5,1.52,.05,.937,2.74)
    for k in range(11):box(ink,.055,j+.5,1.56+k*.074,.05,.697,.033)
    box(ice,.036,j+.5,2.87,.072,.77,.037)
for i,m in enumerate((brass,steel,iron)):
    x=.161+.137*i
    pipe(m,(x,.2,.06),(x,.2,2.678),.066)
    pipe(m,(x,.2,2.678),(x,2.97,2.678),.066)
    for y in (.22,1.39,2.66):pipe(iron,(x,y,2.678),(x,y+.065,2.678),.083)
for z in (.3,.58,2.66):
    pipe(iron,(3.26,.152,z),(6,.152,z),.084)
    for x in (3.4,4.22,5.83):pipe(brass,(x,.152,z),(x+.071,.152,z),.11)
box(ink,4.61,.14,1.664,2.49,.18,1.398)
box(jade,4.61,.249,1.664,2.329,.064,1.23)
stamp(white,'T',3.92,.286,1.769,.83)
stamp(honey,'FREIGHT',5,.29,1.935,.25)
stamp(white,'00   /   K-17',5,.29,1.592,.178)
for j in range(12):box(brass,3.61+j*.181,.294,1.215,.103,.015,.081)
for j in range(3):
    for s in (-1,1):
        pipe(honey,(3.16+.42*j+s*.18,1.518+.42*j,.02),(3.16+.42*j,1.68+.42*j,.02),.023)
for i in range(w):
    for j in range(4):
        box(gold if j%2 else ink,i+.125+j*.25,2.91,.013,.244,.124,.016,.005,-.19)
for y in (.174,2.9):
    box(iron,w,y,.51,.141,.15,1.06)
    box(honey,w,y,1.048,.119,.122,.082)
for z in (.36,.94):pipe(brass,(w,.174,z),(w,2.9,z),.036)
lamp((1.01,2.74,2.76),62,1.7,(.07,.7,1),(.4,1.14,.49))
lamp((5,.8,2.4),65,1.48,(1,.32,.073),(4.44,.32,1.45))
finish('transferDeck',w,d)
