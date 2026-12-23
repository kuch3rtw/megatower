"""Export projected bounding boxes in the coordinate system of each render."""
import json
from pathlib import Path

import numpy as np


def write_bounds(path, mask, *, centered=False, padding=0):
    """Use half-open edges. Sprite coordinates are relative to the draw pivot."""
    rows = np.flatnonzero(mask.any(axis=1))
    cols = np.flatnonzero(mask.any(axis=0))
    if not len(rows):
        raise ValueError(f'Empty scene mask for {path}')
    height, width = mask.shape
    x, y = (width / 2, height / 2) if centered else (0, 0)
    bounds = {
        'left': max(0, int(cols[0]) - padding) - x,
        'top': max(0, int(rows[0]) - padding) - y,
        'right': min(width, int(cols[-1]) + 1 + padding) - x,
        'bottom': min(height, int(rows[-1]) + 1 + padding) - y,
    }
    path.write_text(json.dumps(bounds) + '\n')


def room_bounds(path, depth):
    # The depth pass has no antialiasing. Include the two-pixel colour fringe.
    write_bounds(path, depth < 255, padding=2)


def platform_bounds(directory):
    from PIL import Image
    with Image.open(directory / 'platform.webp') as deck, Image.open(directory / 'railing.webp') as rail:
        mask = np.asarray(deck.getchannel('A')) | np.asarray(rail.getchannel('A'))
    write_bounds(directory / 'platform.bounds.json', mask, centered=True)


if __name__ == '__main__':
    # Refresh the metadata from already baked assets, without a Blender run.
    from PIL import Image
    art = Path(__file__).resolve().parents[1] / 'art/shift'
    for name, file in [('room', 'depth.png'), ('receivingWatch', 'receivingWatchDepth.png')]:
        with Image.open(art / file) as image:
            room_bounds(art / (name + '.bounds.json'), np.asarray(image))
    platform_bounds(art)
