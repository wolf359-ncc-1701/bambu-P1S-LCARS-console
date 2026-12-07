#!/usr/bin/env python3
"""fingerprint.py: deterministic, judge-free comparison of two sets of screenshots (a reference set and ours).

A model judge drifts by about a point between batches, so it cannot steer small design changes. This script measures what the judge keeps
talking about, from pixels alone, and prints one row per state:

  lit      share of lit pixels (brightness sum > 90)
  warm     share of warm pixels (coral, salmon, terracotta, red); strong = also bright
  blue     share of blue-dominant lit pixels
  flat     share of flat fills: lit pixels whose 7 x 7 neighbourhood is nearly one colour (blocks, bars, filled elbows)
  edge     share of pixels on a strong edge (line work)
  lum      mean luminance
  dEMD     distance between the two luminance histograms (0 = identical, in grey levels)
  dMass    mean absolute difference of a 16 x 9 grid of mean luminance (where the visual mass sits), in grey levels

Usage: python fingerprint.py --a shots/ref --b shots/ours [--names main,left,right] [--out table.md]
Images are matched by file name (png or jpg). Needs numpy and Pillow. Only global statistics are used; nothing from the reference is copied.
"""
import argparse, os, sys
import numpy as np
from PIL import Image


def load(path):
    return np.asarray(Image.open(path).convert('RGB').resize((1920, 1080), Image.LANCZOS)).astype(np.float32)


def box(a, k):
    """Mean over a k x k window (edge-padded), via cumulative sums."""
    p = k // 2
    pad = np.pad(a, ((p, p), (p, p)), mode='edge')
    c = np.cumsum(np.cumsum(pad, 0), 1)
    c = np.pad(c, ((1, 0), (1, 0)))
    h, w = a.shape
    s = c[k:k + h, k:k + w] - c[:h, k:k + w] - c[k:k + h, :w] + c[:h, :w]
    return s / (k * k)


def metrics(im):
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    lit = (r + g + b) > 90
    warm = (r > g + 40) & (r > b + 40) & lit
    strong = warm & (r > 170)
    blue = (b > r + 25) & lit
    mean = box(lum, 7)
    var = box(lum * lum, 7) - mean * mean
    flat = lit & (var < 16) & (lum > 25)
    gy, gx = np.gradient(lum)
    edge = np.hypot(gx, gy) > 30
    return {
        'lit': 100 * lit.mean(), 'warm': 100 * warm.mean(), 'strong': 100 * strong.mean(), 'blue': 100 * blue.mean(),
        'flat': 100 * flat.mean(), 'edge': 100 * edge.mean(), 'lum': float(lum.mean()), 'L': lum,
    }


def emd(a, b):
    ha, _ = np.histogram(a, bins=64, range=(0, 255)); hb, _ = np.histogram(b, bins=64, range=(0, 255))
    ca, cb = np.cumsum(ha) / ha.sum(), np.cumsum(hb) / hb.sum()
    return float(np.abs(ca - cb).sum() * (255 / 64))


def mass(lum):
    h, w = lum.shape
    return lum.reshape(9, h // 9, 16, w // 16).mean((1, 3))


def find(folder, name):
    for ext in ('png', 'jpg', 'jpeg'):
        p = os.path.join(folder, f'{name}.{ext}')
        if os.path.exists(p):
            return p
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--a', required=True, help='reference folder'); ap.add_argument('--b', required=True, help='our folder')
    ap.add_argument('--names', default=''); ap.add_argument('--out', default='')
    o = ap.parse_args()
    names = [n for n in o.names.split(',') if n] or sorted({os.path.splitext(f)[0] for f in os.listdir(o.a)} & {os.path.splitext(f)[0] for f in os.listdir(o.b)})
    rows = ['| state | lit % (ref/ours) | warm % | strong % | blue % | flat % | edge % | lum | dEMD | dMass |', '|---|---|---|---|---|---|---|---|---|---|']
    tot = []
    for n in names:
        pa, pb = find(o.a, n), find(o.b, n)
        if not pa or not pb:
            continue
        A, B = metrics(load(pa)), metrics(load(pb))
        d_emd, d_mass = emd(A['L'], B['L']), float(np.abs(mass(A['L']) - mass(B['L'])).mean())
        f = lambda k: f'{A[k]:.1f} / {B[k]:.1f}'
        rows.append(f"| {n} | {f('lit')} | {f('warm')} | {f('strong')} | {f('blue')} | {f('flat')} | {f('edge')} | {A['lum']:.0f} / {B['lum']:.0f} | {d_emd:.1f} | {d_mass:.1f} |")
        tot.append((d_emd, d_mass))
    if tot:
        rows.append(f'| **mean** | | | | | | | | **{np.mean([t[0] for t in tot]):.1f}** | **{np.mean([t[1] for t in tot]):.1f}** |')
    text = '\n'.join(rows)
    print(text)
    if o.out:
        open(o.out, 'w', encoding='utf8', newline='').write(text + '\n')


if __name__ == '__main__':
    sys.exit(main())
