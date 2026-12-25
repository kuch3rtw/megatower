"""Folded duct plates shared by the warehouse and Komachi."""
from shift_scene import bpy, obj

def solid(m,sections):
    size=len(sections[0])
    verts=[(x,-y,z) for section in sections for x,y,z in section]
    faces=[]
    for j in range(len(sections)-1):
        for i in range(size):
            f=j*size+i
            n=j*size+(i+1)%size
            faces.append((f,n,n+size,f+size))
    faces.extend([tuple(reversed(range(size))),tuple(range(len(verts)-size,len(verts)))])
    mesh=bpy.data.meshes.new('Folded sheet')
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    return obj(mesh,m,(0,0,0))

def sweep_profile(at,knots,m,l,r,profile):
    cuts=[l]+[d for d in knots if l<d<r]+[r]
    return solid(m,[[at(s,u,z) for u,z in profile] for s in cuts])
