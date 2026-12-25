"""Night Crew props and indexed actor mesh export in centimetres."""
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
