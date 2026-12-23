"""Shared Blender scene, projection, PBR materials and logistics props for Shift."""
import json
import math
import struct
import tempfile
import zlib
import numpy as np
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = 24
sc.cycles.sample_clamp_indirect = 4
sc.cycles.filter_width = 1.15
sc.cycles.max_bounces = 4
sc.cycles.use_denoising = True
sc.render.film_transparent = True
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'WEBP'
sc.render.image_settings.quality = 97
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.world = bpy.data.worlds.new('City')
sc.world.color = (.14,.24,.4)
bpy.ops.object.camera_add()
cam = sc.camera = bpy.context.object
cam.data.type = 'ORTHO'
direction = Vector((1,-1,math.sqrt(2/3))).normalized()
cam.rotation_euler = (-direction).to_track_quat('-Z','Y').to_euler()
cam.location = Vector((3.5,-3,1.45)) + direction*40
cam.data.ortho_scale = 2440/(96*math.sqrt(2))
sc.render.resolution_x, sc.render.resolution_y = 1680,2440

def mat(name, rgb, metal=.2, rough=.35, emit=0, grain=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    p = nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value = (*rgb,1)
    p['Metallic'].default_value = metal
    p['Roughness'].default_value = rough
    if emit:
        p['Emission Color'].default_value = (*rgb,1)
        p['Emission Strength'].default_value = emit
    # Match the warehouse's two independent scales: fine pigment, broad gloss.
    link=m.node_tree.links.new
    def texture(scale, stretch=(1,1,1)):
        coords=nodes.new('ShaderNodeTexCoord')
        axis=nodes.new('ShaderNodeVectorMath')
        axis.operation='MULTIPLY'
        axis.inputs[1].default_value=stretch
        link(coords.outputs['Object'],axis.inputs[0])
        noise=nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=scale
        noise.inputs['Detail'].default_value=4.5
        noise.inputs['Roughness'].default_value=.63
        link(axis.outputs[0],noise.inputs[0])
        return noise.outputs[0]
    if name in ('Deck','Kraft','Board','Timber','Tape','Enamel','Vermilion'):
        if name=='Deck': pigment,var=texture(10,(.44,1,1)),.18
        elif name=='Timber': pigment,var=texture(4,(.47,11,7)),.34
        elif name in ('Kraft','Board','Tape'): pigment,var=texture(21,(1,1,.48)),.14
        else: pigment,var=texture(14),.095
        tint=nodes.new('ShaderNodeValToRGB')
        for el,q in zip(tint.color_ramp.elements,[-1,1]):
            el.position=.5+.17*q
            el.color=tuple(min(1,v*(1+var*q)) for v in rgb)+(1,)
        link(pigment,tint.inputs[0])
        link(tint.outputs[0],p['Base Color'])
    if grain or name in ('Enamel','Vermilion','Lane','Aluminium'):
        wear=texture(4)
        gloss=nodes.new('ShaderNodeMapRange')
        for i,v in enumerate([.31,.68,rough-.095,rough+.1]): gloss.inputs[i+1].default_value=v
        link(wear,gloss.inputs[0])
        link(gloss.outputs[0],p['Roughness'])
        bump=nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.21
        bump.inputs['Distance'].default_value=.007
        link(wear,bump.inputs['Height'])
        link(bump.outputs[0],p['Normal'])
    return m

def pigment(code):
    return tuple((v/255)**2.2 for v in bytes.fromhex(code))

ink = mat('Gasket',(.008,.015,.029))
navy = mat('Frame',(.024,.048,.095),.46,.32)
steel = mat('Steel',(.105,.175,.235),.52,.31,grain=True)
silver = mat('Aluminium',pigment('899397'),.8,.29)
teal = mat('Enamel',pigment('22686e'),.31,.32)
blue = mat('Container',(.046,.107,.173),.21,.35)
orange = mat('Vermilion',pigment('cb4321'),.18,.36)
sign = mat('Sign',(.61,.061,.012),.16,.35,.13)
gold = mat('Lane',pigment('eaa530'),.46,.38)
paper = mat('Labels',(.84,.80,.69),0,.58)
white = mat('White ink',(.97,.94,.82),.02,.52,.33)
glow = mat('Work light',(.62,.95,1),0,.3,5)
warm = mat('Indicator',(1,.23,.037),0,.3,5)
mint = mat('Status',(.028,1,.75),0,.3,4)
floors = [mat('Deck',pigment(v),.31,.38,grain=True) for v in ['556065','515c62','576067']]
timber=mat('Timber',(.2,.092,.043),.02,.58,grain=True)
iron=mat('Iron',(.037,.052,.082),.72,.35,grain=True)
cream=mat('Paint',(.65,.55,.36),.12,.54)
brass=mat('Brass',(.5,.205,.035),.7,.32)
# Mesh data API keeps thousands of small fittings cheap to build.
def obj(mesh, m, pos):
    o = bpy.data.objects.new(m.name,mesh)
    sc.collection.objects.link(o)
    o.location = (pos[0],-pos[1],pos[2])
    if not mesh.materials: mesh.materials.append(m)
    return o

# Linked mesh data for repeated panels, carton parts and pallets.
# Position, orientation and bevel stay local to each instance.
plates={}
def box(m,x,y,z,w,d,h,b=.012,rot=0):
    key=(m,w,d,h)
    mesh=plates.get(key)
    if mesh is None:
        mesh=plates[key]=bpy.data.meshes.new('Plate')
        bm=bmesh.new()
        bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts:
            v.co.x *= w
            v.co.y *= d
            v.co.z *= h
        bm.to_mesh(mesh)
        bm.free()
    o = obj(mesh,m,(x,y,z))
    if b:
        mod=o.modifiers.new('Rolled edge','BEVEL')
        mod.harden_normals=True
        mod.width,mod.segments=min(b,w*.35,d*.35,h*.35),2
    o.rotation_euler.z=rot
    return o

def pipe(m,a,b,r,n=16):
    v=Vector((b[0]-a[0],a[1]-b[1],b[2]-a[2]))
    mesh=bpy.data.meshes.new('Pipe')
    bm=bmesh.new()
    bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r,depth=v.length)
    bm.to_mesh(mesh)
    bm.free()
    o=obj(mesh,m,[(a[i]+b[i])*.5 for i in range(3)])
    o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
    return o

def lamp(pos,power,size,rgb,target):
    data=bpy.data.lights.new('Area','AREA')
    o=bpy.data.objects.new('Light',data)
    sc.collection.objects.link(o)
    o.location=(pos[0],-pos[1],pos[2])
    data.energy,data.size,data.color=power,size,rgb
    o.rotation_euler=(Vector((target[0],-target[1],target[2]))-o.location).to_track_quat('-Z','Y').to_euler()

def stamp(m,s,x,y,z,size,left=False):
    font=bpy.data.curves.new('Stencil','FONT')
    font.body,font.size,font.align_x,font.align_y=s,size,'CENTER','CENTER'
    if any(ord(ch)>127 for ch in s):
        font.font=jp
    o=obj(font,m,(x,y,z))
    o.rotation_euler=(math.pi/2,0,math.pi/2 if left else 0)

jp=bpy.data.fonts.load(str(next(Path('/System/Library/Fonts').glob('*シック W8.ttc'),None) or
                           next(Path('/System/Library/Fonts').glob('* W8.ttc'))))
def cord(m, points, radius):
    curve=bpy.data.curves.new('Cable','CURVE')
    curve.dimensions='3D'
    curve.bevel_depth=radius
    curve.bevel_resolution=3
    path=curve.splines.new('BEZIER')
    path.bezier_points.add(len(points)-1)
    for h,(x,y,z) in zip(path.bezier_points,points):
        h.co=(x,-y,z)
        h.handle_left_type=h.handle_right_type='AUTO'
    obj(curve,m,(0,0,0))

from warehouse_assets import warehouse_kit
spec=json.loads(Path('src/pages/shift/warehouseKit.json').read_text())
names={'parchment':'Board','card':'Board','wood':'Timber','aqua':'Enamel','orange':'Vermilion'}
materials={name:mat(names.get(name,name.title()),pigment(color),metal,rough)
           for name,(color,metal,rough) in spec['materials'].items()}
assets=warehouse_kit(spec,box,pipe,lambda s,x,y,z,size,m,left: stamp(m,s,x,y,z,size,left),cord,materials)

# Keep Z and colour registered to the warehouse projection.
def png(path, pixels):
    def chunk(tag,body):
        return struct.pack('>I',len(body))+tag+body+struct.pack('>I',zlib.crc32(tag+body))
    h,w=pixels.shape
    rows=b''.join(b'\0'+row.tobytes() for row in pixels)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,0,0,0,0))+
                     chunk(b'IDAT',zlib.compress(rows,9))+chunk(b'IEND',b''))

def render_room(out, base, centered=False):
    from scene_bounds import write_bounds
    w,h = sc.render.resolution_x, sc.render.resolution_y
    with tempfile.TemporaryDirectory() as tmp:
        sc.view_layers[0].use_pass_z=True
        sc.use_nodes=True
        tree=sc.node_tree
        tree.nodes.clear()
        src=tree.nodes.new('CompositorNodeRLayers')
        dst=tree.nodes.new('CompositorNodeOutputFile')
        dst.base_path=tmp
        dst.format.file_format='OPEN_EXR'
        dst.format.color_depth='32'
        tree.links.new(src.outputs['Depth'],dst.inputs[0])
        tree.links.new(src.outputs['Image'],tree.nodes.new('CompositorNodeComposite').inputs[0])
        sc.render.filepath=str(out/(base+'.webp'))
        bpy.ops.render.render(write_still=True)
        z=bpy.data.images.load(str(next(Path(tmp).glob('*.exr'))))
        raw=np.empty(len(z.pixels),dtype=np.float32)
        z.pixels.foreach_get(raw)
        depth=raw.reshape(h,w,4)[::-1,:,0]
        pixels=np.rint((depth-32)*16).clip(0,255).astype('uint8')
        png(out/(base+'Depth.png'),pixels)
        write_bounds(out/(base+'.bounds.json'),pixels<255,centered=centered,padding=2)
        tree.nodes.clear()
        sc.use_nodes=False
