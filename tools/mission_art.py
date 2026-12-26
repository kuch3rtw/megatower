"""Rebuild selected Tsukishima art into a fresh staging directory, never the live game."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from textwrap import indent

ROOT = Path(__file__).resolve().parents[1]
PARTS = {
    'actors': (['figures.py'], ['runner.bin', 'sentinel.bin']),
    'warehouse': (['drum/warehouse.py', 'drum/barrel.py'], ['room.webp', 'standby.webp', 'depth.png', 'room.bounds.json', 'barrel.webp']),
    'underlay': (['drum/warehouse.py'], ['behind.webp', 'behindDark.webp', 'behind.json']),
    'cargo': (['scene.py'], ['cart.webp', 'cartDepth.png', 'case.webp', 'caseDepth.png']),
    'door': (['security/security.py'], ['gate.webp', 'gateDepth.png']),
    'lift': (['freight/tower.py'], ['platform.webp', 'railing.webp', 'platform.bounds.json']),
}


def warehouse_scene(text):
    """Replace the legacy local builders only in the staged Blender script."""
    spec = json.loads((ROOT / 'src/pages/shift/warehouseKit.json').read_text())
    kit = (ROOT / 'tools/warehouse_assets.py').read_text()
    start, end = text.index('def carton('), text.index('def drum(')
    text = text[:start] + kit + '\n' + text[end:]
    start, end = text.index('for y,z,rad in '), text.index('for y in [3.03,5.07,5.22]')
    install = """
assets = warehouse_kit(spec, box, pipe, text, cord, kit_materials)
carton, pallet, crate = assets.carton, assets.pallet, assets.crate
assets.extractor('hall')
"""
    text = text[:start] + install + text[end:]
    plan = json.loads((ROOT / 'src/entities/shift/model/architecture.json').read_text())
    marker = '\nbulkhead()\n'
    if text.count(marker) != 1:
        raise ValueError('Missing warehouse floor pass')
    aisles = (ROOT / 'tools/dock_aisles.py').read_text()
    text = text.replace(marker, marker + aisles + f"\ndock_aisles({plan['rooms']['hall']!r})\n")
    # Move whole assemblies, including labels and local lights, in Blender space.
    hall = plan['rooms']['hall']
    stack, drum, rack = [(x,y) for x,_,y,_ in hall['high'][:3]]
    # A single shallow parcel on the roller frame clears the door in projection.
    start = text.index('pallet(', text.index('# Roller bed'))
    end = text.index('box(panel,6.54', start)
    text = text[:start] + "carton(7,3,1.21,**spec['rackParcel'])\n" + text[end:]
    # Open the left return into the vault, preserving the roof plant and
    # its animated rotors. The inner wall follows the shared room plan.
    shell = plan['warehouse']
    start_wall = shell['vaultPartition']['jambWallStart']
    width = shell['vaultRight'] - start_wall
    center = start_wall + width/2
    first = int(hall['rail']['to'] + .5)
    text = text.replace('count=1 if side else 4', f'count={first} if side else 4')
    text = text.replace('2.52 if side', f'{first+.52} if side').replace('for y in [1.4,6.73]', 'for y in [6.73]')
    # Reuse the original armoured panels on both sides of the shutter.
    span = 1.5 - start_wall
    text = text.replace('for a,l in [(.51,1.98),(3,.99)]:',
                        f'vault_partition()\nfor a,l in [({1.51-span/2},{span-.02}),(3,.99)]:')
    for anchor in ['2.5,2.724', '2.69,2.757']:
        text = text.replace(f'1.5,{anchor},4.03', f'{center},{anchor},{width+.03}')
    start = text.index('    # Return walls, cable')
    end = text.index('    face(black,mid,-4.01', start)
    # Remove the old cross-wall from the new walkable strip at x=-1.
    text = text[:start] + "    if not side:\n" + indent(text[start:end], '    ') + text[end:]
    start = text.index('for x in [-1.26,1.26]:', text.index('# Sensor posts'))
    end = text.index('# Armoured wall', start)
    text = text[:start] + "sensor_posts(shell, hall)\n" + text[end:]
    start = text.index('box(iron,-.89,-3.185')
    end = text.index('box(black,0,-1,.48', start)
    liner = (ROOT / 'tools/vault_back.py').read_text()
    text = text[:start] + f"shell={plan['warehouse']!r}\nhall={hall!r}\n" + liner + '\n' + text[end:]
    start = text.index('# Scanner array')
    text = text[:start] + text[text.index('# Sealed K-series', start):]
    text = text.replace('light(-2,-.3,2.53', 'light(-1,-.3,2.53').replace('light(.85,-2.43', 'light(.85,-2.1')
    hatch = plan['duct']['warehouse']
    for first, last, (x,y), (u,v), cover in [
        ('# Flush maintenance lid', '# Sensor posts', (2,7), (hatch['x'], hatch['y']), False),
        ('# The inboard crate', '# Roller bed', (6,3), drum, True),
        ('# Roller bed', '# A loaded flight', (7,3), rack, True),
        ('# A loaded flight', 'for y in [4.68,5.32]:', (5,6), stack, True),
    ]:
        i = text.index(first)
        j = text.index(last, i)
        move = f"""
group = set(scene.objects) - before
for obj in group:
    if obj.parent is None:
        obj.location.x += {u-x}
        obj.location.y -= {v-y}
"""
        if cover:
            move += 'dock_cover.update(group)\n'
        text = text[:i] + 'before = set(scene.objects)\n' + text[i:j] + move + text[j:]
    text = text.replace('# Save an editable', f'dock_cover.update(dock_cargo({hall!r}))\n# Save an editable')
    start = text.index('for x,y,n in [', text.index('# Sealed K-series transport containers'))
    end = text.index('light(-1.04,-.77,2.82', start)
    text = text[:start] + '''before = set(scene.objects)
assets.stock(hall['stock'])
dock_cover.update(set(scene.objects) - before)
''' + text[end:]
    # Bind the original shaders before weathering and grain read their colours.
    start = text.index('for m in [wall,steel,iron,black,orange')
    palette = f"""
spec = {spec!r}
kit_materials = {{name:globals()[name] for name in spec['materials']}}
for name,(color,metal,rough) in spec['materials'].items():
    inputs = kit_materials[name].node_tree.nodes['Principled BSDF'].inputs
    inputs['Base Color'].default_value = tuple((v/255)**2.2 for v in bytes.fromhex(color)) + (1,)
    inputs['Metallic'].default_value = metal
    inputs['Roughness'].default_value = rough
"""
    return text[:start] + palette + text[start:]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('parts', nargs='+', choices=[*PARTS, 'all'])
    parser.add_argument('--sources', type=Path, default=ROOT.parent / 'megastack-materials/night-crew')
    parser.add_argument('--blender', default=os.getenv('BLENDER', '/Applications/Blender 4.5 LTS.app/Contents/MacOS/Blender'))
    args = parser.parse_args()
    sources = args.sources.expanduser().resolve() / 'art'
    jobs = list(PARTS) if 'all' in args.parts else list(dict.fromkeys(args.parts))
    if not shutil.which(args.blender):
        parser.error('Blender not found. Set BLENDER or --blender.')
    if 'actors' in jobs:
        face = Path(os.getenv('REN_BLEND', '~/MEGATOWER/character-lab/output/ren_uniform_v1/Ren-Uniform-V1.blend')).expanduser()
        if not face.is_file():
            parser.error('Set REN_BLEND to the Character Lab source .blend')
    if jobs != ['actors']:
        import numpy as np
        from PIL import Image
        from scene_bounds import room_bounds, platform_bounds

    # Legacy generators use two working directories and the same /tmp names.
    # Give each pass its own copy of the scripts and a private render cache.
    run = Path(tempfile.mkdtemp(prefix='megastack-art-', dir='/tmp'))
    ready = run / 'ready'
    ready.mkdir()
    print('Staging:', run, flush=True)
    for job in jobs:
        scripts, outputs = PARTS[job]
        work = run / job
        out = work / 'art/shift'
        out.mkdir(parents=True)
        cache = work / 'render'
        if job != 'actors':
            depot = (work if job == 'cargo' else run / 'megastack-materials/night-crew') / 'art/depot'
            depot.mkdir(parents=True, exist_ok=True)
            for name in ['render.py', 'layout.json', 'plans.json']:
                shutil.copyfile(sources / 'depot' / name, depot / name)

        def copy_script(name):
            dest = work / Path(name).name
            text = (sources / 'shift' / name).read_text()
            if job == 'lift':
                # Only the moving deck is needed from the archive. Keep both
                # full rails without the tall beacons that obscure the rider.
                text = text[:text.index('def weather(')] + text[text.index('# Moving deck and rail'):]
                posts = text.index('for x,y in [(5.61,8.44)')
                text = text[:posts] + text[text.index("save('railing')", posts):]
            if name == 'drum/warehouse.py':
                text = warehouse_scene(text)
            if job == 'actors':
                # The guard has no armour module. Use its free joint for a
                # detachable pass, animated with the other bones in Motion.
                marker = 'def watchman():'
                if text.count(marker) != 1:
                    raise ValueError('Missing guard model')
                text = text.replace(marker, marker + """
    plate(25,ink,0,0,0,16,3,22,1)
    plate(25,silver,0,0,11,6,3,5,.6)
    for side in (-1,1):
        plate(25,'f99b28',0,side*1.6,-1,13,1,16,.3,finish=2)
        plate(25,ink,0,side*2.2,2,13,.6,3,.2)
        plate(25,'ffe3a2',0,side*2.2,-6,8,.6,2,.2,finish=2)
""")
            if job == 'underlay':
                # Insert into the staged copy only. Use both lighting setups,
                # the same camera and the same depth export as the main pass.
                marker = "with_depth('room')"
                if text.count(marker) != 1:
                    raise ValueError('Missing warehouse depth pass')
                text = text.replace(marker, (ROOT / 'tools/reveal_floor.py').read_text() + '\n' + marker)
            dest.write_text(text.replace('/tmp/mtshift', str(cache)))
            return dest

        for name in scripts:
            print('Blender:', name, flush=True)
            subprocess.run([args.blender, '-b', '--factory-startup', '--disable-autoexec',
                            '--python-exit-code', '1', '-P', copy_script(name)], cwd=work, check=True)
        if job == 'actors':
            out = work
        elif job == 'underlay':
            raw = cache / 'drum'
            normal = ready / 'depth.png'
            if not normal.exists():
                normal = ROOT / 'art/shift/depth.png'
            depth = np.fromfile(raw / 'room.raw', dtype='f').reshape(2440, 1680)
            # Only store pixels uncovered by removing foreground geometry.
            front = np.asarray(Image.open(normal), dtype='f')
            cover = (front < 255) & ((depth - 32) * 16 > front + 1.5)
            mask = Image.fromarray(cover.astype('uint8') * 255)
            bounds = mask.getbbox()
            if not bounds:
                raise ValueError('Empty underlay')
            (out / 'behind.json').write_text(json.dumps(dict(u=bounds[0], v=bounds[1])) + '\n')
            for name, target in [('room', 'behind'), ('standby', 'behindDark')]:
                layer = Image.open(raw / (name + '.webp')).convert('RGBA')
                layer.putalpha(mask)
                layer.crop(bounds).save(out / (target + '.webp'), quality=88, method=6)
        elif job == 'lift':
            for name in ['platform.webp', 'railing.webp']:
                shutil.copyfile(cache / 'freight' / name, out / name)
            platform_bounds(out)
        elif job == 'warehouse':
            # drum/pack.py also installs the superseded B1 scene. Keep only the upper floor.
            raw = cache / 'drum'
            depth = np.fromfile(raw / 'room.raw', dtype='f').reshape(2440, 1680)
            pixels = np.clip((depth - 32) * 16, 0, 255).round().astype('uint8')
            Image.fromarray(pixels).save(out / 'depth.png')
            room_bounds(out / 'room.bounds.json', pixels)
            for name in ['room.webp', 'standby.webp', 'barrel.webp']:
                shutil.copyfile(raw / name, out / name)
        else:
            pack = copy_script(str(Path(scripts[0]).with_name('pack.py')))
            subprocess.run([sys.executable, '-I', pack, *(['room'] if job == 'cargo' else [])], cwd=work, check=True)
            if job == 'cargo':
                out = work
        for name in outputs:
            path = out / name
            if not path.stat().st_size:
                raise ValueError(f'Empty export: {path}')
            shutil.copyfile(path, ready / name)
    print('Ready:', ready)


if __name__ == '__main__':
    main()
