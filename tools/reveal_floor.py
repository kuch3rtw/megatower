"""Blender fragment staged by mission_art.py before the warehouse depth pass."""
from mathutils import Vector

# Interior structures that can stand between a walkable cell and the camera.
# Keep shadows, reflected light and the original floor markings.
scene.view_layers[0].update()
for ob in scene.objects:
    if ob.type not in {'MESH', 'CURVE', 'FONT'}:
        continue
    center = ob.matrix_world @ ((Vector(ob.bound_box[0]) + Vector(ob.bound_box[6])) * 0.5)
    x, y, z = center.x, -center.y, center.z
    if z < 0.07:
        continue
    if (5.4 <= x <= 7.6 and 2.2 <= y <= 3.8 or
            4.35 <= x <= 5.65 and 5.35 <= y <= 6.7 or
            -0.5 <= x <= 3.6 and 2.25 <= y <= 2.81 or
            3.35 <= x <= 3.65 and -1.65 <= y <= 2.5 or
            3.3 <= x <= 5.1 and -1.65 <= y <= .55 or
            -2.55 <= x <= 2.6 and -2.55 <= y <= 0.55):
        ob.visible_camera = False
