"""Blender 4.5 LTS -b -t 4 -P tools/receiving.py from the repository root."""
import bpy
import math
from mathutils import Vector
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 6
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.quality = 94
scene.view_settings.view_transform = 'AgX'
scene.world = bpy.data.worlds.new('Ambient')
scene.world.color = (.32, .39, .5)
bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
cam.data.type = 'ORTHO'
direction = Vector((1, -1, math.sqrt(2/3))).normalized()
cam.rotation_euler = (-direction).to_track_quat('-Z', 'Y').to_euler()
for pos, energy, color in [((2,-4,8), 590, (.78,.91,1)), ((7,-1,5), 290, (1,.82,.62))]:
    bpy.ops.object.light_add(type='AREA', location=pos)
    lamp = bpy.context.object
    lamp.data.energy, lamp.data.color, lamp.data.size = energy, color, 5

def render(name, center, width, height):
    cam.location = Vector(center) + direction * 40
    cam.data.ortho_scale = max(width, height) / (96 * math.sqrt(2))
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.filepath = str(Path.cwd() / 'art/shift' / (name + '.webp'))
    bpy.ops.render.render(write_still=True)

def mat(name, rgb):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    return m

steel = mat('Steel', (.12,.16,.20))
dark = mat('Inset', (.028,.046,.069))
paint = mat('Teal', (.015,.32,.32))
white = mat('Stencil', (.88,1,.95))
yellow = mat('Safety', (.92,.44,.046))

def box(x,y,z,w,d,h,m=steel):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x,-y,z))
    ob = bpy.context.object
    ob.dimensions = w,d,h
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(m)
    bevel = ob.modifiers.new('Edges','BEVEL')
    bevel.width, bevel.segments = .014, 2

def portal():
    frame = mat('Gunmetal', (.035,.075,.12))
    trim = mat('Brushed edges', (.32,.48,.56))
    enamel = mat('Harbour enamel', (.012,.215,.255))
    inset = mat('Inset enamel', (.008,.11,.15))
    rubber = mat('Rubber', (.004,.009,.018))
    light = mat('Strip', (.57,1,1))
    light.use_nodes = True
    shader = light.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Emission Color'].default_value = (.31,.93,1,1)
    shader.inputs['Emission Strength'].default_value = 3

    def export(name):
        render('receiving' + name, (0,0,1.2), 192, 400)
        for obj in list(scene.objects):
            if obj.type in {'MESH', 'FONT'}:
                bpy.data.objects.remove(obj, do_unlink=True)

    for x in [-.565,.565]:
        box(x,0,1.2,.135,.19,2.4,frame)
        box(x,.105,1.2,.084,.025,2.33,trim)
        box(x,.123,1.26,.051,.021,1.84,dark)
        for z in [.18,2.23]:
            box(x,.063,z,.15,.19,.32,steel)
            box(x,.166,z,.104,.018,.13,yellow)
        for z in [.58,1.9]:
            box(x,.147,z,.035,.025,.32,white)
    box(0,0,2.4,1.29,.24,.18,frame)
    box(0,.122,2.44,1.24,.037,.036,trim)
    box(0,.141,2.365,.93,.028,.045,light)
    box(0,0,.02,1.1,.22,.04,steel)
    box(0,.084,.048,.96,.027,.02,yellow)
    box(.58,.14,1.06,.22,.12,.43,rubber)
    box(.58,.206,1.06,.18,.018,.39,steel)
    box(.58,.22,1.06,.14,.012,.34,rubber)
    export('Frame')

    box(0,-.045,1.17,1.08,.085,2.34,rubber)
    box(0,.008,1.17,1.01,.035,2.29,enamel)
    box(0,.034,1.82,.94,.02,.78,inset)
    box(0,.05,1.82,.89,.018,.71,paint)
    bpy.ops.object.text_add(location=(0,-.062,1.83),rotation=(math.pi/2,0,0))
    letters = bpy.context.object
    letters.data.body = '10'
    letters.data.align_x = letters.data.align_y = 'CENTER'
    letters.data.size = .78
    letters.data.extrude = .003
    letters.data.bevel_depth = .005
    letters.data.materials.append(white)
    box(0,.04,1.38,.95,.04,.055,trim)
    box(0,.041,1.21,.86,.036,.204,rubber)
    for x in [-.24,0,.24]:
        box(x,.063,1.23,.211,.02,.073,trim)
    box(0,.039,.71,.83,.03,.69,inset)
    box(0,.06,.71,.77,.018,.63,enamel)
    for z in [.52,.61,.7]:
        box(-.12,.08,z,.35,.03,.031,frame)
    box(.31,.09,.83,.056,.055,.34,trim)
    box(0,.042,.19,.96,.038,.23,steel)
    for x in [-.35,-.18,0,.18,.35]:
        box(x,.068,.2,.08,.014,.124,yellow)
        bpy.context.object.rotation_euler.y = .42
    export('Leaf')

    # The visible return is the left wall of the passage. Recessed lights
    # and transverse tread strips show depth even at the overview scale.
    box(-.55,-.14,1.2,.1,.35,2.5,rubber)
    box(0,-.67,-.05,1.2,1.45,.1,frame)
    for i in range(5):
        y = -.145 - .27*i
        box(0,y,.009,1,.25,.016,steel if i < 2 else frame)
        box(0,y+.105,.021,.96,.018,.016,trim if i < 2 else dark)
    box(-.45,-.12,1.47,.03,.044,1.28,light)
    for side in [-1,1]:
        box(side*.122,-.27,.045,.30,.087,.014,light)
        bpy.context.object.rotation_euler.z = -side*.48
    export('Passage')

portal()

# Matching cut edges. The outer face carries a narrow safety stripe.
def curb(name, edge, cells, doorway=None):
    for obj in list(scene.objects):
        if obj.type in {'MESH', 'FONT'}:
            bpy.data.objects.remove(obj, do_unlink=True)
    for along_x in (True, False):
        for cell in cells:
            if along_x and cell == doorway:
                continue
            def strip(offset, z, length, width, height, material):
                v = edge + offset
                if along_x:
                    box(cell,v,z,length,width,height,material)
                else:
                    box(v,cell,z,width,length,height,material)
            strip(0,.067,.992,.135,.154,dark)
            strip(0,.155,.988,.165,.05,steel)
            strip(.069,.09,.91,.016,.034,yellow)
    render(name,(3.5,-3.5,0),1680,864)

curb('receivingWall',6.5,range(1,7),doorway=2)
# The last two bays on either side are the freight lift.
curb('receivingHallCurb',7.5,range(6))
