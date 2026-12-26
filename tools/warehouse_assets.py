"""One set of models for the logistics rooms. Coordinates are in floor tiles."""
from math import cos, sin, tau
from types import SimpleNamespace


def floor_tiles(layout):
    """Match RoomLayout's union, in stable order for seeded surface wear."""
    return sorted({(x, y) for left, right, back, front in layout['floor']
                   for x in range(left, right + 1) for y in range(back, front + 1)})


def panel_mount(layout, name):
    control = layout['panels'][name]
    return control['panel']['x'], control['panel']['y'], control['height']


def railing(rail, box, dark, bright):
    a, b = rail['from'], rail['to']
    mid, length = (a+b)/2, b-a

    def bar(material, u, z, width, depth, height):
        if rail['axis'] == 'y':
            box(material, u, rail['line'], z, width, depth, height)
        else:
            box(material, rail['line'], u, z, depth, width, height)

    for u in [a+.06, mid, b-.06]:
        bar(dark, u, .07, .17, .22, .14)
        bar(bright, u, .5, .082, .09, .96)
        bar(dark, u, .72, .088, .096, .14)
    for z in [.45, .99]:
        bar(bright, mid, z, length-.04, .09, .09)
        for u in [a+.23, mid-.19, mid+.19, b-.23]:
            bar(dark, u, z, .12, .099, .098)


def warehouse_kit(spec, box, pipe, text, cord, materials):
    m = SimpleNamespace(**materials)

    def carton(x, y, z, w, d, h, kind=0):
        # z is the base. Keep the tape, seams and labels at the same scale.
        box((m.kraft, m.card, m.parchment)[kind], x, y, z+h*.5, w, d, h, .014)
        box(m.tape, x, y, z+h-.035, .12, d+.008, .08, .003)
        box(m.tape, x, y, z+h+.004, .12, d, .006, .001)
        box(m.brown, x, y, z+h+.008, .007, d, .006, .001)
        box(m.paper, x-w*.26, y, z+h+.008, w*.24, d*.46, .006, .001, rot=.05)
        box(m.paper, x+w*.17, y+d/2+.004, z+h*.52, w*.39, .01, h*.42, .002)
        for j in range(7):
            box(m.black, x+w*(.03+j*.037), y+d/2+.012, z+h*.55, .008+.01*(j%2), .005, h*.13, 0)
        text('UP', x+w*.5+.006, y, z+h*.42, min(.13, h*.33), m.brown, True)
        for side in (-1, 1):
            box(m.brown, x+w*.5+.005, y+side*.158, z+h*.44, .008, .021, .15, .002)
            box(m.brown, x+w*.5+.005, y+side*.158, z+h*.44+.061, .008, .048, .03, .002)

    def pallet(x, y, z):
        for dx in (-.39, 0, .39):
            box(m.wood, x+dx, y, z+.064, .134, .96, .126, .008)
        for j in range(5):
            box(m.card, x, y-.39+.194*j, z+.15, .96, .161, .05, .006)

    def crate(x, y, z=0, scale=1):
        a = .47 * scale
        box(m.black, x, y, z+a, 2*a, 2*a, 2*a, .04)
        box(m.iron, x, y, z+2*a, 1.83*a, 1.83*a, .04, .02)
        for side in (0, 1):
            def face(mat, u, v, h, w, d, length):
                if side:
                    u, v, w, d = v, u, d, w
                box(mat, x+u*a, y+v*a, z+h*a, w*a, d*a, length*a, .007)
            face(m.wall, 0, 1, 1, 1.76, .04, 1.7)
            for j in range(-3, 4):
                face(m.iron, j*.22, 1.03, 1, .16, .03, 1.52)
            for u in (-.73, .73):
                face(m.black, u, 1.06, 1, .13, .06, 1.95)
                face(m.steel, u, 1.1, 1.58, .16, .05, .22)
                face(m.iron, u, 0, 2.05, .12, 2, .055)
            face(m.black, 0, 1.07, 1.7, 2.05, .08, .15)
            face(m.brass, 0, 1.08, .46, 2.05, .04, .065)
            face(m.white, -.27, 1.09, 1.31, .47, .02, .32)
            for i in range(5):
                face(m.black, -.43+i*.06, 1.11, 1.32, .031, .01, .17)

    def sealed(x, y, paint, count, serial, top_height=.87):
        pallet(x, y, 0)
        enamel = getattr(m, paint)
        for k in range(count):
            height = top_height if k == count-1 else .87
            z = .195 + k*.92 + height/2
            box(enamel, x, y, z, .94, .93, height, .053)
            for h in (.038-height/2, height/2-.038):
                box(m.iron, x, y, z+h, .98, .977, .084)
            for j in (-.33, .33):
                box(m.steel, x+j, y, z, .074, .96, height+.04)
                box(m.steel, x, y+j, z, .96, .074, height+.04)
                box(m.black, x+j, y+.484, z, .094, .035, .15)
            box(m.cream, x+.474, y, z, .016, .41, .27)
            text('K'+str(serial), x+.488, y, z, .185, m.black, True)
            box(m.cream, x, y+.47, z, .4, .014, .19)
            for j in range(7):
                box(m.black, x-.13+.04*j, y+.48, z, .013+.01*(j%2), .012, .11)

    def stock(placements):
        builders = {'sealed': sealed, 'crate': crate}
        for entry in placements:
            args = dict(entry)
            build = builders[args.pop('model')]
            build(**args)

    def extractor(room, moving=True):
        # Moving blades are drawn by the game. Bake only the fixed hardware.
        fan = spec['extractor']
        mount = fan['mounts'][room]
        x, y, z = mount['x'], mount['y'], mount['height']
        r = fan['radius']
        box(m.slate, x-.075, y, z, .37, r*2.15, r*2.15, .053)
        pipe(m.black, (x+.08,y,z), (x+.14,y,z), r)
        if not moving:
            for j in range(fan['blades']):
                a = tau*j/fan['blades']
                blade = box(m.iron, x+.185, y+r*.48*cos(a), z+r*.48*sin(a), .067, .345*r, .89*r, .03)
                blade.rotation_euler.x = 1.22-a
        for u in (-1, 1):
            for v in (-1, 1):
                p, q = y+u*r*.898, z+v*r*.898
                pipe(m.steel, (x+.12,p,q), (x+.132,p,q), .037)
        for j in range(12):
            a = tau*j/12
            p, q = y+r*.965*cos(a), z+r*.965*sin(a)
            pipe(m.brass, (x+.235,p,q), (x+.247,p,q), .019)
        pipe(m.steel, (x+.18,y,z), (x+.255,y,z), .14)
        for k in (.43, .68, .96):
            pts = [(x+.25,y+r*k*cos(tau*j/32),z+r*k*sin(tau*j/32)) for j in range(33)]
            cord(m.iron if k < .9 else m.steel, pts, .014 if k < .9 else .024)
        for j in range(4):
            a = tau*j/8
            pipe(m.black, (x+.265,y+cos(a)*r,z+sin(a)*r), (x+.265,y-cos(a)*r,z-sin(a)*r), .014)

    return SimpleNamespace(carton=carton, pallet=pallet, crate=crate, stock=stock, extractor=extractor)
