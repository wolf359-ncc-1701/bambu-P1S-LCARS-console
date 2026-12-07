#!/usr/bin/env python3
"""Self-test for fingerprint.py: synthetic images with known answers. Run: python test_fingerprint.py"""
import os, sys, tempfile
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fingerprint as fp


def canvas(color=(0, 0, 0)):
    return np.full((1080, 1920, 3), color, dtype=np.uint8)


def block(im, x, y, w, h, color):
    im[y:y + h, x:x + w] = color
    return im


def save(im, folder, name):
    os.makedirs(folder, exist_ok=True)
    Image.fromarray(im).save(os.path.join(folder, name + '.png'))


def main():
    failures = []

    def check(cond, msg):
        print(('PASS ' if cond else 'FAIL ') + msg)
        if not cond:
            failures.append(msg)

    base = block(canvas(), 200, 200, 600, 300, (90, 96, 120))              # a flat slate block
    warm = block(base.copy(), 1000, 200, 400, 200, (240, 110, 80))        # plus a flat coral block
    stripes = canvas()
    for x in range(0, 1920, 8):                                           # vertical hairlines: lots of edges, no flat fill
        stripes[:, x:x + 2] = (60, 160, 210)

    m0, m1, ms = fp.metrics(base.astype(np.float32)), fp.metrics(warm.astype(np.float32)), fp.metrics(stripes.astype(np.float32))
    check(m0['warm'] < 0.1, f"slate block carries no warm pixels ({m0['warm']:.2f} %)")
    check(m1['warm'] > 3.0, f"coral block shows up as warm share ({m1['warm']:.2f} %)")
    check(m0['flat'] > 6.0, f"a flat slate block counts as flat fill ({m0['flat']:.2f} %)")
    check(ms['edge'] > m0['edge'] * 3, f"hairlines have a much higher edge share than one block ({ms['edge']:.2f} against {m0['edge']:.2f})")
    check(fp.emd(m0['L'], m0['L']) == 0.0, 'a histogram is at distance 0 from itself')
    check(fp.emd(m0['L'], m1['L']) > 0.5, 'adding a bright block moves the luminance histogram')
    check(float(np.abs(fp.mass(m0['L']) - fp.mass(m1['L'])).mean()) > 1.0, 'adding a block in a new place moves the mass layout')

    with tempfile.TemporaryDirectory() as d:
        save(base, os.path.join(d, 'a'), 's1'); save(warm, os.path.join(d, 'b'), 's1')
        check(fp.find(os.path.join(d, 'a'), 's1') is not None and fp.find(os.path.join(d, 'a'), 'missing') is None, 'find() matches file names and ignores missing ones')
    print('OK' if not failures else f'{len(failures)} FAILED')
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
