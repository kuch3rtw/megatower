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
    if (ob in dock_cover or
            shell['vaultLeft'] <= x <= 3.6 and 2.25 <= y <= 2.81 or
            3.35 <= x <= 3.65 and -1.65 <= y <= 2.5 or
            3.3 <= x <= 5.1 and -1.65 <= y <= .55 or
            -.6 <= x <= .6 and -1.6 <= y <= -.4):
        ob.visible_camera = False
