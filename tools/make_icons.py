#!/usr/bin/env python3
"""Generate the PWA icons for Boing Gardens.

The icon is the game in three strokes: the slate void, the cream sweep of the
rope, and the jumper above it in her teal and rose. Drawn at 64 px and scaled
with nearest-neighbour, so the pixels stay the pixels - the same rule the toon
pass applies on screen. Run from anywhere:

    python3 tools/make_icons.py

Writes icons/*.png next to the repo root. Re-run after any palette change;
the outputs are committed, the script is here so they are reproducible.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'icons'
BASE = 64  # the pixel grid everything is drawn on

# The palette, straight from toon.js and the page CSS.
VOID = (0x0a, 0x0e, 0x14)    # the page background, and the icon ground
ROPE = (0xf2, 0xec, 0xd2)    # cream: the sweep, the brightest thing on screen
HAIR = (0x1f, 0x5a, 0x66)    # the teal bob
TOP = (0xc9, 0x4f, 0x6d)     # rose: the figure pops against the slate
SKIN = (0xd9, 0xa8, 0x78)    # limbs
SPARK = (0xa8, 0xec, 0xff)   # the live-wire cyan, where the sweep passes


def draw_art(s=1.0):
    """Draw the icon on a BASE x BASE image.

    s scales the art about the centre: 1.0 fills the square, a smaller value
    pulls it inside the maskable safe zone. Coordinates are in grid units.
    """
    img = Image.new('RGB', (BASE, BASE), VOID)
    d = ImageDraw.Draw(img)

    def box(x0, y0, x1, y1):
        # map a grid rectangle through the scale about the centre
        cx, cy = BASE / 2, BASE / 2
        f = lambda v, c: c + (v - c) * s
        return [f(x0, cx), f(y0, cy), f(x1, cx), f(y1, cy)]

    # the sweep: an ellipse whose ends sit at hand height and whose bottom is
    # the rope at the low point of its turn, where it passes the feet
    w = max(2, round(4 * s))
    d.arc(box(10, -2, 54, 62), start=0, end=180, fill=ROPE, width=w)

    # the jumper: hair, top, arms reaching down to the handles, legs
    d.rectangle(box(26, 8, 38, 18), fill=HAIR)     # the teal bob
    d.rectangle(box(25, 18, 39, 36), fill=TOP)     # the rose top
    d.rectangle(box(35, 9, 37, 11), fill=ROPE)     # the hair clip
    a = max(2, round(2 * s))
    d.line(box(28, 21, 13, 29), fill=SKIN, width=a)   # arms to the handles
    d.line(box(36, 21, 51, 29), fill=SKIN, width=a)
    d.rectangle(box(28, 36, 31, 44), fill=SKIN)    # legs
    d.rectangle(box(33, 36, 36, 44), fill=SKIN)

    # the spark: one live point where the rope is at its lowest
    k = max(2, round(3 * s))
    d.rectangle(box(31, 56, 31 + k, 56 + k), fill=SPARK)
    return img


def save(img, name, size, resample):
    out = img.resize((size, size), resample) if size != BASE else img
    out.save(OUT / name)
    print(f'{OUT.relative_to(ROOT)}/{name}  {size}x{size}')


def main():
    OUT.mkdir(exist_ok=True)
    art = draw_art(1.0)
    N = Image.Resampling.NEAREST
    L = Image.Resampling.LANCZOS

    save(art, 'icon-192.png', 192, N)                    # x3, whole pixels
    save(art, 'icon-512.png', 512, N)                    # x8, whole pixels
    save(art, 'favicon-32.png', 32, N)                   # /2, whole pixels
    save(art, 'apple-touch-icon.png', 180, L)            # not a multiple: smooth
    save(draw_art(0.78), 'icon-maskable-512.png', 512, N)  # art inside the safe circle


if __name__ == '__main__':
    main()