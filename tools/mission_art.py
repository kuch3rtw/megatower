"""Rebuild selected Tsukishima art into a fresh staging directory, never the live game."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PARTS = {
    'shaft': (['shaft/shaft.py'], ['relay.webp', 'bank.webp', 'ladderDepth.png']),
    'actors': (['figures.py'], ['runner.bin', 'sentinel.bin']),
    'warehouse': (['drum/warehouse.py', 'drum/barrel.py'], ['room.webp', 'standby.webp', 'depth.png', 'barrel.webp']),
    'underlay': (['drum/warehouse.py'], ['behind.webp', 'behindDark.webp', 'behind.json']),
    'cargo': (['scene.py'], ['cart.webp', 'cartDepth.png', 'case.webp', 'caseDepth.png']),
    'door': (['security/security.py'], ['gate.webp', 'gateDepth.png']),
    'lift': (['freight/tower.py'], ['platform.webp', 'railing.webp']),
}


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
            if name == 'drum/warehouse.py':
                marker = '# Sealed K-series transport containers'
                if text.count(marker) != 1:
                    raise ValueError('Missing vault cargo pass')
                text = text.replace(marker, (ROOT / 'tools/vault_back.py').read_text() + '\n' + marker)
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
            import json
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
        elif job == 'warehouse':
            # drum/pack.py also installs the superseded B1 scene. Keep only the upper floor.
            raw = cache / 'drum'
            depth = np.fromfile(raw / 'room.raw', dtype='f').reshape(2440, 1680)
            Image.fromarray(np.clip((depth - 32) * 16, 0, 255).round().astype('uint8')).save(out / 'depth.png')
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
