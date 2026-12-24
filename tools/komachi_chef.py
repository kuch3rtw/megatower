"""Komachi chef. Same centimetres, joints, loft helpers and utensils as Night Crew."""
import math, struct
from math import cos, sin, tau
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

directory=Path('/tmp/komachi-stage')
directory.mkdir(exist_ok=True)
parts=[]
ink,ivory,silver='192135','f5e5c4','bacad2'
white,indigo,rust='fff5df','234363','c9461c'
skin,hair='e99c60','483435'

def add(bone,color,verts,faces,finish=0,smooth=True):
    geo=bpy.data.meshes.new(color)
    geo.from_pydata(verts,[],faces)
    for f in geo.polygons: f.use_smooth=smooth
    obj=bpy.data.objects.new(color,geo)
    parts.append((bone,obj,color,finish))
    return obj

def loft(b,col,sections,n=10,power=1,finish=0,smooth=True):
    verts=[];faces=[]
    def shape(x):return math.copysign(abs(x)**power,x)
    for j,(z,w,d,*off) in enumerate(sections):
        x,y=off or (0,0)
        for i in range(n):
            t=tau*(i+.5)/n
            verts.append((x+w*shape(cos(t)),y+d*shape(sin(t)),z))
            if j:
                a=(j-1)*n+i
                c=(j-1)*n+(i+1)%n
                faces.append((a,c,c+n,a+n))
    faces.extend([tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))])
    obj=add(b,col,verts,faces,finish,smooth)
    for cap in (-2,-1):obj.data.polygons[cap].use_smooth=False
    return obj

def plate(b,col,x,y,z,w,d,h,bevel=1,tilt=0,finish=1):
    r=min(bevel,w*.35,h*.35,d*.35)
    rings=[(-h/2,w/2-r,d/2-r),(-h/2+r,w/2,d/2),(h/2-r,w/2,d/2),(h/2,w/2-r,d/2-r)]
    obj=loft(b,col,rings,8,.19,finish,False)
    obj.data.transform(Matrix.Translation((x,y,z)) @ Matrix.Rotation(tilt,4,'Y'))
    return obj

def pipe(b,col,a,c,r,finish=1):
    v=Vector(c)-Vector(a)
    obj=loft(b,col,[(0,r,r),(v.length,r,r)],8,1,finish)
    obj.data.transform(Matrix.Translation(a) @ v.to_track_quat('Z','Y').to_matrix().to_4x4())
    return obj

def utensils():
    loft(17,'e6ddc9',[(0,7,7),(3,12,12),(10,16,16),(11,16,16)],20)
    loft(17,'137082',[(8,15.6,15.6),(10,16.3,16.3)],20)
    loft(17,'41251d',[(11,14,14),(11.3,14,14)],20)
    loft(18,'dd8f26',[(11.4,14,14),(12,14,14)],20)
    for s in (-1,1):
        pipe(18,'fff0b5',(5*s,4,11),(5*s,4,13),4.4)
        pipe(18,'fda829',(5*s,4,13),(5*s,4,13.4),2.6)
        plate(18,'276542',s*7,-5,13,7,6,4)
        pipe(19,'dab772',(s*2,-25,0),(s*.9,2,0),.9)
        pipe(20,'f2bc48',(s,0,0),(s,0,-25),1.3)
    for i in range(-2,3):
        pipe(21,'e3deb0',(-24,i*2,0),(-14,i*2,0),1.6)
        pipe(21,'71bb39' if i%2 else '368228',(-14,i*2,0),(24+i,i*3,-2),1.8)
    plate(22,ink,0,0,0,4,17,4)
    plate(22,silver,0,18,-2,2,21,10,.7)
    plate(22,ivory,0,18,-6,2.1,21,2,.3)

def export(name):
    # Indexed vertices: position 1/100 cm, signed normal, joint, sRGB, finish.
    vertices={};indices=[]
    for bone,obj,col,finish in parts:
        geo=obj.data
        geo.calc_loop_triangles()
        for tri in geo.loop_triangles:
            for i in tri.vertices:
                v=geo.vertices[i]
                normal=v.normal if geo.polygons[tri.polygon_index].use_smooth else tri.normal
                record=struct.pack('<3h3bB3sB',*(round(x*100) for x in v.co),*(round(x*127) for x in normal),bone,bytes.fromhex(col),finish)
                indices.append(vertices.setdefault(record,len(vertices)))
    with open(directory/(name+'.bin'),'wb') as f:
        f.write(struct.pack('<I',len(vertices)))
        f.writelines(vertices)
        f.write(struct.pack('<%dH'%len(indices),*indices))
    print(name,len(vertices),len(indices)//3,'triangles',flush=True)

# Broad double-breasted jacket, tied indigo apron and rolled sleeves.
loft(0,ink,[(-15,22,14),(7,23,15),(16,19,14)],12,.71)
loft(0,indigo,[(-31,28,12,0,9),(-26,28,13,0,8),(9,24,17,0,1)],12,.55)
loft(0,rust,[(-27,28.5,13.2,0,8),(-24,28.5,13.5,0,8)],12,.55)
loft(1,ivory,[(0,24,17),(14,26,19),(30,26,18),(45,27,17),(53,18,14),(57,12,10)],12,.71)
loft(1,indigo,[(0,25,18),(11,27,20),(14,27,20)],12,.67)
loft(1,rust,[(9,27.6,20.5),(13,27.6,20.5)],12,.69)
loft(1,ink,[(51,15,12),(58,12,10),(61,11,10)])
plate(1,white,0,18,30,24,3,33)
for s in (-1,1):
    for z in (21,30,39): pipe(1,ink,(8*s,18,z),(8*s,21,z),1.6)
    pipe(1,rust,(s*10,8,55),(0,19,43),1.8)
    plate(1,indigo,s*7,-20,11,14,6,8,1,s*.31)
    plate(1,indigo,s*5,-20,0,6,3,20,1,-s*.22)
# Round cheeks, silver sideburns, dark sweeping moustache and pleated toque.
loft(2,skin,[(-2,9,10),(3,13,14),(10,15,15),(20,15,15),(26,13,13)],12,.76,4)
loft(2,hair,[(6,13,9,0,-6),(18,16,12,0,-4),(25,15,14)],12,.73)
for s in (-1,1):
    plate(2,skin,15*s,0,11,4,6,8,1,finish=4)
    plate(2,silver,14*s,4,15,3,6,11)
    pipe(2,hair,(2*s,15,16),(10*s,12.7,17),1.5)
    pipe(2,ink,(4*s,15.2,13),(8*s,14.4,13),1.1)
    pipe(2,hair,(1*s,16,8),(10*s,13,5),2.6)
plate(2,skin,0,15,10,6,6,5,1.5,finish=4)
loft(2,white,[(19,16,16),(26,17,17),(32,21,20),(37,20,19),(40,15,14)],16,.78)
loft(2,rust,[(21,16.9,17),(25,17.4,17.3)],16,.78)
for i in range(14):
    a=tau*i/14
    pipe(2,ivory,(16*cos(a),16*sin(a),27),(19*cos(a),18*sin(a),36),2.6,0)
for i,s in enumerate((-1,1)):
    leg=3+i*3
    arm=9+i*3
    loft(leg,ink,[(-44,9,9),(-29,11,11),(-5,12,12),(4,9,10)])
    loft(leg+1,indigo,[(-41,8,8),(-15,10,10),(4,10,10)])
    loft(leg+2,ink,[(-9,9,17,0,5),(1,10,17,0,5),(10,8,8)],10,.62)
    plate(leg+2,rust,0,5,-9,19,35,3)
    loft(arm,white,[(-32,8,8),(-21,11,11),(0,12,12),(7,8,8)],10,.74)
    loft(arm,indigo,[(-24,11.5,11.5),(-19,11.5,11.5)])
    loft(arm+1,skin,[(-29,5,5),(-9,8,8),(4,7,7)],10,1,4)
    loft(arm+1,ivory,[(-10,9,9),(-7,10,10),(2,10,10)])
    loft(arm+2,ink,[(-15,4,5),(-10,6,8),(5,6,6)],8,.71)
    pipe(arm+2,ink,(-4*s,1,-3),(-7*s,4,-10),2.75,0)
utensils()
export('chef')
