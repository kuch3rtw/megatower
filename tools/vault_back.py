"""Insert the refrigerated liner inside the existing roof and fan housings."""
left, back, right = shell['vaultLeft'], shell['vaultBack'], shell['vaultRight']
front = hall['rail']['to']
# The old logistics wall now starts at y=2.5. Complete the floor at its return.
for x, y in floor_tiles(hall):
    if x < 0 and y > 0:
        box(black,x,y,-.35,1,1,.61)
        box(deck[(x-y)%3],x,y,-.041,.992,.992,.08,.008)
        for t in [-.39,.39]:
            box(slate,x+t,y,.002,.023,.82,.009)

# Insulated service plenum between the roof plant and the vault.
for side in (False, True):
    def face(m,u,v,z,w,d,h):
        box(m,v,u,z,d,w,h) if side else box(m,u,v,z,w,d,h)
    start, end, edge = (back,front,left) if side else (left,right,back)
    mid, span = (start+end)/2, end-start
    outer = shell['serviceBack']
    face(iron,mid,(outer+edge)/2,1.71,span,edge-outer,3.42)
    face(black,mid,(outer+edge)/2,3.5,span+.12,edge-outer+.12,.23)
    for i in range(round(span)):
        u = start+i+.5
        face(iron,u,(outer+edge)/2,3.625,.963,edge-outer-.14,.03)
        for k in range(5):
            face(black,u,outer+.18+k*.105,3.648,.68,.054,.024)
        face(steel,u-.405,edge-.21,3.655,.076,.16,.028)
    face(orange,mid,edge+.035,3.48,span,.065,.067)
    for i in range(round(span)):
        u = start+i+.5
        face(panel if side else aqua,u,edge,1.64,.98,.064,3.28)
        face(steel,u-.48,edge+.03,1.66,.044,.048,3.32)
        face(ice,u,edge+.05,3.1,.78,.045,.045)
        if side:
            face(black,u,edge+.04,1.8,.87,.065,1.86)
            if u in (-1, 0):
                # Locked drawers recessed in the refrigeration cabinet.
                for k in range(3):
                    z = 1.34 + k*.53
                    face(iron,u,edge+.09,z,.81,.11,.48)
                    face(slate,u,edge+.15,z,.72,.035,.385)
                    face(black,u,edge+.18,z+.065,.42,.04,.12)
                    face(steel,u,edge+.21,z+.085,.34,.04,.043)
                    face(cream,u-.19,edge+.18,z-.095,.21,.023,.072)
                    face(warm,u+.24,edge+.18,z-.095,.092,.026,.041)
                continue
            for k in range(7):
                face(aqua,u,edge+.09,1.18+.21*k,.77,.08,.14)
                face(warm if k==2 else ice,u-.28,edge+.14,1.19+.21*k,.12,.02,.034)
box(iron,(left+outer)/2,(back+outer)/2,1.8,left-outer,back-outer,3.6)
# Keep the rear access lane free below the illuminated sign.
cx = (left+right)/2
box(black,cx,back+.08,2.13,4.87,.12,1.97)
box(orange,cx,back+.16,2.13,4.75,.065,1.84)
text('09',cx-.93,back+.203,2.1,1.46,cream)
stamp('保 管 庫',cx+.98,back+.206,2.36,.274,cream)
text('K - 1 7',cx+.98,back+.206,1.94,.253,cream)
for j in range(8):
    box(cream,cx+.49+.132*j,back+.205,1.61,.061,.012,.16,0).rotation_euler.y=.37
box(luminous,cx,back+.19,3.14,4.55,.069,.042)
# Armoured supply trunking below the bay number, clear of the rear aisle.
for z,finish in [(.52,steel),(.73,iron),(.94,orange)]:
    pipe(finish,(left+1,back+.11,z),(right-1,back+.11,z),.072)
for x in (cx-1.65,cx,cx+1.65):
    box(black,x,back+.11,.73,.18,.23,.74)
    box(steel,x,back+.235,.73,.09,.04,.61)
light(.7,-.85,3.55,155,(.6,.81,1),2.6,(.8,-1,0))
light(left+.38,1.6,2.7,66,blue,.8)


def sensor_posts(shell, hall):
    sensors, stand = shell['sensors'], shell['caseStand']
    radius, top = sensors['radius'], sensors['upper']
    # Flush warning strips follow the actual trip perimeter, even without power.
    for sign in (-1, 1):
        for across in (True, False):
            def stripe(m, offset, z, width, depth, angle=0):
                dx,dy = offset, sign*radius
                if not across:
                    dx,dy,width,depth = dy,dx,depth,width
                box(m,stand['x']+dx,stand['y']+dy,z,width,depth,.006,.001,rot=angle)
            stripe(black,0,.009,2*radius,.145)
            for i in range(-6,7):
                stripe(yellow,i*radius/7,.014,.078,.115,.45*sign)
    for dx in (-radius, radius):
        for dy in (-radius, radius):
            x, y = stand['x'] + dx, stand['y'] + dy
            stack = next((item for item in hall['stock']
                          if abs(item['x']-x) < .5 and abs(item['y']-y) < .5), None)
            # The near receiver sits on the shallow upper tote.
            base = .195 + (stack['count']-1)*.92 + stack.get('top_height',.87) if stack else 0
            box(iron,x,y,(base+top)/2,.089,.089,top-base)
            box(steel,x,y,base+.033,.177,.177,.066)
            for z in (sensors['lower'], top):
                if z <= base:
                    continue
                box(black,x,y,z-.045,.147,.147,.123)
                box(orange,x,y,z-.094,.153,.153,.027)
                box(steel,x,y,z+.016,.121,.121,.019)


def vault_partition():
    # Only the return beyond the logistics wall has a low sill.
    h, d = (shell['vaultPartition'][key] for key in ('height', 'thickness'))
    for i in range(round(shell['vaultPartition']['jambWallStart']-left)):
        x = left+i+.5
        box(iron,x,front,h/2,.998,d,h)
        box(panel,x,front+d/2,.5*h,.92,.026,h*.66)
        box(steel,x,front,h,.997,d+.045,.043)
        box(ice,x,front+d/2+.018,h-.055,.79,.023,.024)
        box(black,x-.47,front,h*.54,.06,d+.075,h*1.08)
        for t in (-.38,.38):
            box(steel,x+t,front+.086,.16,.041,.018,.12)
    # Inlaid corners mark traversable tiles at both sides of the laser field.
    cx_case,cy_case = shell['caseStand']['x'],shell['caseStand']['y']
    occupied = {(obj['x'],obj['y']) for obj in hall['stock']}
    for x,y in floor_tiles(hall):
        if not (left < x < right and back < y < front) or (x,y) in occupied or (x,y)==(cx_case,cy_case):
            continue
        for sign in (-1,1):
            box(steel,x+.34*sign,y+.41*sign,.006,.15,.025,.01)
            box(steel,x+.41*sign,y+.34*sign,.006,.025,.15,.01)
