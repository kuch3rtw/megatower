"""Extend the archived 0..7 warehouse deck beside the moving 3x3 lift."""
def dock_edges(floor):
    # The archive has wall footings along row and column zero. The vault
    # behind them has full walls. The lift carries its own moving rails.
    deck_cells = floor | {(u, 0) for u in range(8)} | {(0, u) for u in range(8)}
    for x, y in sorted(deck_cells):
        if min(x, y) < 0 or max(x, y) < 7 or 6 <= min(x, y) and max(x, y) <= 8:
            continue
        for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
            if (x + dx, y + dy) not in deck_cells and min(x + dx, y + dy) >= 0:
                yield x, y, dx, dy


def dock_aisles(hall):
    floor = set(floor_tiles(hall))
    for x, y in sorted(floor):
        if max(x, y) < 8 or 6 <= min(x, y) and max(x, y) <= 8:
            continue
        box(black, x, y, -.35, 1, 1, .61, .012)
        box(deck[(x*13+y*7+x*y)%3], x, y, -.041, .992, .992, .08, .008)
        for s in (-1, 1):
            plank(iron, x+s*.409, y+s*.445, .001, .083, .013)
    for x, y, dx, dy in dock_edges(floor):
        def trim(material, offset, z, width, depth, height):
            box(material, x+dx*offset, y+dy*offset, z,
                depth if dx else width, width if dx else depth, height, .006)
        if max(x, y) >= 8:
            trim(iron, .52, -.31, .998, .10, .66)
            trim(steel, .58, -.52, .98, .04, .055)
            trim(slate, .58, -.18, .86, .04, .16)
            trim(warm, .605, -.18, .42, .018, .032)
        # Outside the tile so a load can sit flush against the edge.
        trim(black, .551, .067, 1, .10, .154)
        trim(steel, .556, .155, .99, .112, .05)
        trim(yellow, .61, .09, .91, .016, .034)


def dock_cargo(hall):
    light(9.8,6.6,4.8,145,(.6,.8,1),2.6,(8.8,4,0))
    light(3.1,10.4,4.5,124,(.69,.84,1),2.3,(4,8,0))
    before = set(scene.objects)
    px, _, py, _ = hall['low'][1]
    pallet(px,py,0)
    carton(px-.19,py,.18,.43,.83,.44,1)
    carton(px+.225,py+.12,.18,.36,.61,.32,0)
    carton(px-.07,py+.06,.637,.59,.56,.39,2)
    return set(scene.objects) - before


dock_cover = set()
