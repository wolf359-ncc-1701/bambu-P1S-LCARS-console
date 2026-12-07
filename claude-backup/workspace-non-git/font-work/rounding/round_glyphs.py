"""Prototype: round the convex corners of a TTF's glyphs with exact tangent arcs.

Morphological opening (erode by r, then dilate by r) with skia-pathops: every convex
corner tighter than r becomes a circular arc of radius r tangent to both edges; corners
already rounder than r, straight edges and concave corners are left as they are.
A glyph whose outline would lose a contour, a hole or too much area falls back to a
smaller radius (then to the original), so dots and counters never disappear.

usage: python round_glyphs.py SRC.ttf OUT_DIR TEXT_FILE r1 r2 ...
"""
import os
import sys

import pathops
from fontTools import subset
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROUND = (pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4.0)


def band(path, r):
    b = pathops.Path(path)
    b.stroke(2 * r, *ROUND)
    b.convertConicsToQuads()
    return b


def offset(path, r, op):
    out = pathops.op(path, band(path, r), op, fix_winding=True, keep_starting_points=False)
    out.convertConicsToQuads()
    return out


def stats(path):
    outer = holes = 0
    for c in path.contours:
        a = c.area
        if a < 1:
            continue
        if c.clockwise:
            outer += 1
        else:
            holes += 1
    return outer, holes, path.area


def open_glyph(src, r, rin=0):
    base = pathops.Path(src)
    base.simplify(fix_winding=True)
    o0, h0, a0 = stats(base)
    if a0 < 1 or (r <= 0 and not rin):
        return base, 0
    for f in (1.0, 0.75, 0.5, 0.3):
        rr = r * f
        try:
            if rr:
                cand = offset(offset(base, rr, pathops.PathOp.DIFFERENCE), rr, pathops.PathOp.UNION)
                # strokes thinner than 2r vanish in the opening; give them back, rounded as far as
                # their width allows (the corner slivers the opening cut off are thinner still and
                # do not survive this second, smaller opening)
                resid = pathops.op(base, cand, pathops.PathOp.DIFFERENCE, fix_winding=True)
                small = rr * 0.45
                thin = offset(offset(resid, small, pathops.PathOp.DIFFERENCE), small, pathops.PathOp.UNION)
                cand = pathops.op(cand, thin, pathops.PathOp.UNION, fix_winding=True)
                # crumbs: specks and pinholes left where the two passes meet
                keep = pathops.Path()
                for c in cand.contours:
                    if abs(c.area) >= 0.6 * rr * rr:
                        keep.addPath(c)
                cand = keep
            else:
                cand = pathops.Path(base)
            if rin:
                # closing: concave corners and joins get a fillet of radius rin (the "gooey" join)
                cand = offset(offset(cand, rin, pathops.PathOp.UNION), rin, pathops.PathOp.DIFFERENCE)
            cand.simplify(fix_winding=True)
        except pathops.PathOpsError:
            continue
        o1, h1, a1 = stats(cand)
        if (o1, h1) == (o0, h0) and -0.08 <= (a0 - a1) / a0 <= 0.08:
            return cand, rr
    return base, 0


def main():
    src, out_dir, text_file, *radii = sys.argv[1:]
    text = open(text_file, encoding='utf-8').read()
    os.makedirs(out_dir, exist_ok=True)
    for spec in radii:
        r, rin = (list(map(float, spec.split(':'))) + [0])[:2]
        f = TTFont(src)
        o = subset.Options()
        o.layout_features = ['*']
        o.hinting = False
        s = subset.Subsetter(o)
        s.populate(text=text)
        s.subset(f)
        gs = f.getGlyphSet()
        glyf, hmtx = f['glyf'], f['hmtx']
        short = []
        for name in f.getGlyphOrder():
            g = glyf[name]
            if g.numberOfContours <= 0:
                continue
            p = pathops.Path()
            gs[name].draw(p.getPen())
            q, used = open_glyph(p, r, rin)
            if r and used < r * 0.99 and abs(used) > 0 or (r and used == 0 and not rin):
                short.append(name)
            tp = TTGlyphPen(None)
            q.draw(Cu2QuPen(tp, max_err=0.5, reverse_direction=False))
            ng = tp.glyph()
            ng.recalcBounds(glyf)
            glyf[name] = ng
            hmtx[name] = (hmtx[name][0], ng.xMin)
        for t in ('fpgm', 'prep', 'cvt '):
            if t in f:
                del f[t]
        f.flavor = 'woff2'
        p = os.path.join(out_dir, f'R{int(r)}_{int(rin)}.woff2')
        f.save(p)
        print(f'r={r:g} rin={rin:g}: {os.path.getsize(p) // 1024} KB, smaller radius used on {len(short)} glyphs')


if __name__ == '__main__':
    main()
