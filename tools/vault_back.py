"""Staged in the warehouse generator after building the back wall."""
# The original deck already extends to y=-3.5. Recess the back wall and
# its sign under the existing roof, keeping the exterior fans registered.
for ob in scene.objects:
    if ob.type not in {'MESH', 'FONT'}:
        continue
    x, y, z = ob.location
    # Keep the roof duct behind the recessed 09 sign.
    if abs(x) < .01 and abs(y - 4.01) < .01 and abs(z - 2.58) < .01:
        ob.scale.y = .35
    if -2.7 < x < 3.22 and 2.82 < y < 3.54 and 0.1 < z < 3.24:
        ob.location.y += 0.56

box(iron, 0, -3.72, 3.36, 7, .69, .26)
box(black, 0, -3.58, -.05, 7, .18, .1)
for x in (-2, 2, 3):
    # Close off the space behind the stacks with the bases of the vents.
    box(iron, x, -3.04, .52, .99, 1.03, 1.06, .03)
    box(slate, x, -3.04, 1.05, .96, .97, .06)
    for z in (.22, .39, .56, .73):
        box(black, x, -2.51, z, .81, .03, .07)
for x in (-1, 0, 1):
    box(steel, x, -3.42, .009, .95, .045, .016)
    box(cold, x, -3.42, .02, .44, .025, .014)
