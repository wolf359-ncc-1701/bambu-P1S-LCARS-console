## Part 1: Research

### 1. Apple’s Dynamic Island: Shape, Concentricity, Alignment & Animation

**Documented by Apple**
- **Shape & presentation modes:** In Apple’s Human Interface Guidelines for *Live Activities* (`https://developer.apple.com/design/human-interface-guidelines/live-activities`) and WWDC23 Session 10194, *Design dynamic Live Activities* (`https://developer.apple.com/videos/play/wwdc2023/10194/`), the Dynamic Island is an opaque black pill-shaped container anchored around the TrueDepth camera sensor with three presentations: **compact**, **minimal** (attached or detached pill/circle), and **expanded**.
- **Concentricity (`inner corner radius + padding = outer corner radius`):**
  - The HIG *Live Activities* guide explicitly instructs designers to *"Use consistent margins and concentric placement"* and specifies: *"when placing a rounded rectangle near a corner of your Live Activity, match its corner radius to the outer corner radius of the Live Activity by subtracting the margin and using a SwiftUI container to apply the correct corner radius"* via `ContainerRelativeShape` (`https://developer.apple.com/documentation/swiftui/containerrelativeshape`).
  - WWDC23 Session 10194 states: *"Be concentric with its shape. This is when rounded shapes nest inside of each other with even margins all the way around."* The companion WWDC23 spatial UI guidance gives the exact algebraic formula: `inner corner radius + padding = outer corner radius`.
  - In iOS 26 / macOS 26, Apple formalized this further in SwiftUI with `ConcentricRectangle` (`https://developer.apple.com/documentation/swiftui/concentricrectangle`) and `containerShape(_:)`, which automatically derive nested corner radii concentric to a parent container or device bezel.
- **Content alignment & visual cues:**
  - Compact views must stay as narrow as possible and *"snug against the sensor region"* with no wasted space; expanded views should *"wrap around / hug the sensor"* while maintaining the relative placement of elements across compact and expanded transitions.
  - In WWDC23 10194, Apple recommends emphasizing *"rounded, thicker shapes"* in expanded views and—notably for your owner's intuition—suggests mentally **blurring** the layout to judge whether elements sit in an optically balanced position inside the curved island.
- **Corner-radius numbers & Apple Design Resources:** Apple’s HIG does **not** publish hardcoded point values for Dynamic Island corner radii for developers to type in; instead, Apple directs developers to `ContainerRelativeShape` / `ConcentricRectangle` and provides exact device templates in the Apple Design Resources Figma and Sketch UI kits (updated at WWDC23).
- **Expanding/merging animation — Apple docs vs. third parties:**
  - **What Apple documents:** WWDC23 10194 covers *content* transitions (such as `contentTransition` / replace and numeric transitions using blur/opacity) and cohesive compact-to-expanded layout transitions, **not** the internal rendering algorithm of the black island silhouette itself.
  - **Third-party only:** Describing the Dynamic Island’s split/merge ("mitosis") animation as a **metaball** or **gooey blur-and-threshold** effect comes entirely from third-party analyses and recreations—for example, Kavsoft’s SwiftUI `Canvas` metaball tutorials using `.blur(radius:)` + `.alphaThreshold(min: 0.5)` and Robb Böhnke’s *SwiftUI Snippet: Mitosis* (June 2025).
  - **Inference (not documented by Apple):** As Böhnke notes when comparing implementations, naive blur + `alphaThreshold` is hard to tune without distorting resting shape bounds; Apple’s production compositor almost certainly uses a GPU **Signed Distance Field (SDF)** or analytic smooth-minimum shader rather than a Gaussian blur pass.

---

### 2. Apple’s "Continuous Corners" vs. Circular Arcs

**Documented by Apple**
- Core Animation exposes `CALayer.cornerCurve` with `CALayerCornerCurve.circular` vs. `CALayerCornerCurve.continuous` (`https://developer.apple.com/documentation/quartzcore/calayercornercurve`, iOS 13+ / macOS 10.15+).
- SwiftUI exposes the matching `RoundedRectangle(cornerRadius:style:)` with `RoundedCornerStyle.circular` ("Quarter-circle rounded rect corners") vs. `RoundedCornerStyle.continuous` (`https://developer.apple.com/documentation/swiftui/roundedcornerstyle/continuous`).
- Apple does **not** publicly document the exact mathematical equations or Bézier control points behind `.continuous`.

**Known from third-party reverse-engineering**
- **Why circular arcs feel abrupt:** A circular rounded rectangle is only **$G^1$ continuous** (tangent-continuous): curvature jumps instantaneously from $\kappa = 0$ on the straight edge to $\kappa = 1/R$ on the quarter-circle, creating a perceptible optical "hump" or "snag" at the join.
- **What Apple actually draws (not a pure superellipse):**
  - Early analyses guessed iOS 7’s icon mask was a Lamé superellipse ($|x|^n + |y|^n = 1$) with exponent $n \approx 5$.
  - When PaintCode extracted the raw `UIBezierPath(roundedRect:cornerRadius:)` paths (`https://www.paintcodeapp.com/news/code-for-ios-7-rounded-rectangles`) and Figma engineer Daniel Furse analyzed them in *Desperately seeking squircles* (2018, `https://www.figma.com/blog/desperately-seeking-squircles/`), they showed Apple’s continuous corner is actually a **flat-sided piecewise cubic Bézier** shape:
    - Each corner eats farther into the straight edge than a circular arc—PaintCode measured a corner setback factor of **`1.528665 × r`** (clamped at half the shortest edge).
    - Each quadrant uses three segments: two cubic ease-in/ease-out transition curves (with $\kappa = 0$ at the flat side, giving **$G^2$ continuity** with the straight edge) flanking a near-circular middle arc.
  - The Linebender *Squircles* wiki (`https://linebender.org/wiki/curves/squircle/`) notes that Apple’s raw extracted path actually has minor quirks (slight asymmetry and a small curvature discontinuity entering the middle arc, suggesting hand-tuned Béziers), whereas a **flat-sided superellipse with exponent $n = 3$** (or Figma’s symmetric clothoid-inspired Bézier-arc-Bézier construction at ~60% corner smoothing) achieves clean $G^2$ curvature continuity with a very similar visual profile.

---

### 3. The Classic "Gooey / Metaball" Technique

- **Documented technique:** Popularized on the web by Lucas Bebber in *The Gooey Effect* (CSS-Tricks, Feb 2015, `https://css-tricks.com/gooey-effect/`), the effect applies an SVG `<feGaussianBlur>` followed by an `<feColorMatrix>` that steeply amplifies and shifts the alpha channel (a high-contrast alpha threshold, equivalent to SwiftUI’s `.blur()` + `.alphaThreshold(min: 0.5)`).
- **Why it produces smooth rounded joins (mathematical analysis / inference):**
  - Convolving a binary shape indicator $I(x,y) \in \{0,1\}$ with an isotropic 2D Gaussian $G_\sigma$ is exact **2D heat diffusion** for time $t = \sigma^2/2$.
  - Along an isolated straight edge, symmetry keeps the $u = 0.5$ contour stationary ($\frac{1}{2}\operatorname{erfc}(0) = 0.5$).
  - At a **90° convex corner**, ink diffuses outward into $270^\circ$ of empty space, pulling the $u = 0.5$ level set inward along the implicit $C^\infty$ curve $\Phi(x/\sigma)\,\Phi(y/\sigma) = \frac{1}{2}$ (where $\Phi$ is the standard normal CDF):
    - Along the $45^\circ$ diagonal ($x = y$), $\Phi(x/\sigma) = 1/\sqrt{2} \implies x = y \approx 0.545\,\sigma$. That matches the apex pullback of a circular fillet of radius $r_{\text{pullback}} = \frac{0.545}{1 - 1/\sqrt{2}}\,\sigma \approx \mathbf{1.86\,\sigma}$.
    - Yet its **radius of curvature at the $45^\circ$ apex** is tighter: $R_{\text{apex}} \approx \mathbf{1.37\,\sigma}$, while curvature decays exponentially to $0$ over $\sim 2.5\text{–}3\,\sigma$ along the straight edges. **So Gaussian diffusion naturally creates a $C^\infty$ squircle-like continuous corner!**
  - At a **90° concave corner** or narrow gap, diffusion from both sides sums above $0.5$, pushing the boundary outward into a smooth fillet/bridge (a metaball neck).
  - **The fatal catch for thin typography:** Diffusion is non-local. On a stroke of width $w$, the opposite edge’s Gaussian tail reaches the boundary when $w \lesssim 2.5\,\sigma$ (at $w = 2\sigma$ each side erodes by $\sim 0.06\,\sigma$; below $w \approx 1.35\,\sigma$ the stroke **vanishes**). On an isolated dot of diameter $d$, the center drops below $0.5$ and vanishes when $d \le 2\sqrt{2\ln 2}\,\sigma \approx 2.35\,\sigma$. Symmetrically, any counter gap $g \le 1.35\,\sigma$ **fuses shut**.

---

## Part 2: Design

### A. The Rounding Rule ($r_g$ in Font Units)

Let’s check the actual geometry of your LCARS system first:
- **WD-XL Lubrifont metrics:** Per the Google Fonts Vertical Metrics documentation, WD-XL Lubrifont uses **UPM = 1000**, a condensed rectangular advance width of **765**, an ideographic box of **−120 to 880**, and an ideographic character face (`icfb..icft`) of **−104 to 814** (918 u tall).
- **Effective rendered size:** At CSS `14–28 px` scaled `1.08×`, the Chinese em-box is **`15.1–30.2 px`** (so **1 CSS px $\approx$ 66 u at 14 px**, and **33 u at 28 px**).
- **Why strict Dynamic-Island concentricity ($r_g = R - \text{padding}$) does NOT work on glyphs:**
  - In a `24 px` pill ($R = 12\text{ px}$) with a `14 px` label (`~13.9 px` ink height), vertical padding is $\approx 5.05\text{ px}$.
  - Concentricity gives $r_g = 12 - 5.05 = \mathbf{6.95\text{ px}}$ ($\approx 460\text{ u}$)! That is **2×–4× wider than the entire Chinese stroke** (~75–120 u) and half the height of the glyph; every stroke would collapse into a blob.
  - Note that Apple itself **never** applies concentricity to text glyphs inside the Dynamic Island (it applies concentricity to nested buttons, cards, and thumbnails; text remains sharp-terminal SF Pro).
- **Why one single value in font units *can* still belong to the pill family:**
  - Across LCARS pills of varying heights, vertical padding scales roughly with label size ($H \approx 1.6\text{–}1.75 \times S_{\text{CSS}}$, e.g. `24 px / 14 px = 1.71`, so $R = H/2 \approx 0.80\,S_{\text{eff}} \approx 800\text{ u}$). Because $R / S_{\text{eff}}$ is nearly constant across pill heights, **a single radius in font units stays a near-constant harmonic fraction of $R$ across all pill sizes**.
  - At the same time, glyph geometry imposes a hard physical ceiling: a stroke of width $w$ becomes a full semicircular pill end (literally the exact $r / \text{thickness} = 0.5$ proportion of an LCARS pill!) at $r_g = w/2$, and collapses completely for $r_g \ge w/2$.

**Proposed single-font rule (proportional to stroke width, harmonized to em/pill ratio):**
$$r_{\text{out}} = \min\!\Big(k_w \cdot w_{\text{stem}},\; 0.42 \cdot w_{\min},\; k_R \cdot \frac{R_{\text{ref}}}{S_{\text{eff}}} \cdot \text{UPM}\Big)$$
- **Convex (outer) corner radius $r_{\text{out}}$:** Set $k_w \in [0.22,\, 0.32]$ of median stem width $w_{\text{stem}}$ (and hard-cap at $0.42\,w_{\min}$ for thin inner strokes). On UPM 1000 where condensed CJK stems are typically ~80–110 u (measure your exact subset first), this yields a single font-wide radius in the range **`20–30 u`**, with **`24 u`** as the primary starting value.
  - Relative to the reference `24 px` pill ($R_{\text{ref}} \approx 795\text{ u}$), $r_{\text{out}} = 24\text{ u} \approx \mathbf{0.030\,R_{\text{ref}}}$ ($\approx 1/33$ of pill radius).
  - Do **not** push to $0.5\,w$ (~45–50 u): full pill ends turn Chinese into soft "marshmallow" *Yuanti* (幼圆), which clashes with sharp condensed Antonio and collapses thin strokes in complex Hanzi.
- **Concave (inner) corner radius $r_{\text{in}}$:** Decouple from $r_{\text{out}}$ and keep **`0 u`** (or at most **`6–8 u`**). Rounding concave corners fills in stroke junctions and chokes tiny counters at 14 px.
- **The fundamental trade-off (be realistic about pixel scale):**
  - At `14 px` (`15.1 px` eff.), `24 u` is **`0.36 CSS px`** (`0.72` device px on 2× Retina, `1.09` device px on 3×). On a 1× monitor at 14 px it is sub-pixel (invisible); at `28 px` (`30.2 px` eff.) it is **`0.73 CSS px`** (`1.45`–`2.18` device px, cleanly visible).
  - You cannot make $r_{\text{out}} \ge 1\text{ CSS px}$ at 14 px (`66 u`) because $2 \times 66 = 132\text{ u}$ exceeds the width of almost every stroke in the font. This is an unavoidable geometric limit of Hanzi stroke density.

---

### B. Comparing the Three Outline-Rounding Algorithms

| Criterion | 1. Raster Blur + Threshold + Trace (Potrace / marching squares) | 2. Vector Morphological Opening / Closing (`skia-pathops` / `pyclipper`) | 3. Direct Bézier Corner Filleting (Circular or $G^2$ Continuous) |
|---|---|---|---|
| **Tangency guarantee** | Asymptotically $C^\infty$ before tracing, **no exact tangency** after vectorization; straight stems often get subtle wobble. | **Exact $G^1$ tangency** to both incident lines/curves (`skia-pathops` keeps native curves and emits exact conic arcs). | **Exact $G^1$** (circular) or **exact $G^2$** (continuous squircle); zero disturbance to untouched edges. |
| **Convex vs. concave** | **Coupled** in one pass (same $\sigma$ shrinks convex corners AND bridges concave corners). | **Completely decoupled:** Opening (`erode` $\to$ `dilate`) rounds *only convex*; Closing (`dilate` $\to$ `erode`) rounds *only concave*. | **Fully selectable per vertex** by signed turn angle (can even separate outer 90° turns from stroke terminals!). |
| **Stroke weight & counters** | **High risk:** thin strokes ($w < 2.5\sigma$) thin out; tight counters ($g < 2.5\sigma$) shrink or bridge shut. | **Zero weight change** where $w > 2r_{\text{out}}$; **zero counter closing** during opening ($r_{\text{in}} = 0$). | **Zero weight change**, **zero counter closing**, **zero accidental topological merges**. |
| **Small details (dots `丶`, short ticks)** | Dots shrink and **vanish** if diameter $\le 2.35\sigma$. | Vanishes if inscribed diameter $\le 2r_{\text{out}}$, **unless** guarded by per-contour fallback radius. | **Never vanishes:** setback $t$ clamps to $\le 0.45\,L_{\text{seg}}$, gracefully scaling down on tiny segments. |
| **Pre-rounded corners (WD-XL Lubrifont!)** | Rounds uniformly regardless of curve representation. | **Idempotent & representation-agnostic:** any existing corner with $r < r_{\text{out}}$ is brought up to $r_{\text{out}}$; any corner with $r \ge r_{\text{out}}$ is left untouched. | **Blind to existing small curves:** if WD-XL Lubrifont already drew a `10 u` rounded curve with no sharp vertex ($\Delta\theta = 0$), vertex-based filleting skips it! |
| **Point count / file size** | High bloat (entire glyph re-traced from pixels). | Moderate and clean (`skia-pathops` preserves existing curves; avoid `pyclipper`, which polygonizes curves into dense polylines). | **Lowest / optimal** (only sharp vertices gain 2–4 points). |
| **Determinism** | Deterministic for fixed DPI, but grid-phase sensitive. | **100% deterministic**, grid-independent. | **100% deterministic**, grid-independent. |

**Recommendation: Route 2 — Vector Morphological Opening via `skia-pathops` (with per-contour thin-feature fallback)**
1. **Why Route 2 wins specifically for WD-XL Lubrifont:** Because WD-XL Lubrifont *already* has squircle/pre-rounded corners on many strokes, Route 3’s sharp-vertex detector will miss existing sub-target curves (`8–15 u`) and produce inconsistent corners, while Route 1 (raster blur) will choke counters and thin out dense Hanzi strokes. Morphological opening in `skia-pathops` (`erode(r)` then `dilate(r)` using exact round-join stroke bands) is **idempotent**, **curve-preserving** (unlike polygon-only `pyclipper`), **decouples convex from concave corners**, and enforces a uniform minimum corner radius $r_{\text{out}}$ across sharp terminals and tight pre-rounded bends alike.
2. **How to get Apple-like $G^2$ continuous corners if desired (and whether it’s worth it):**
   - *Quantitative reality check:* For a corner of radius $r$, the maximum radial deviation between a circular arc and an Apple/Figma continuous corner is only $\sim 5\text{–}8\%$ of $r$. At $r_{\text{out}} = 24\text{ u}$ (`0.36–0.73 CSS px`), that difference is **`0.02–0.06 CSS px`**—completely invisible even on a 3× Retina screen. Plain circular arcs from `skia-pathops` are visually indistinguishable from $G^2$ squircles at 14–28 px. (Conversely, on your **30 px LCARS elbows**, $6\%$ is ~1.8 px—*that* is where continuous corners actually pay off!)
   - *If you still want true $G^2$ corners on large display glyphs:* After `simplify()`, identify line-to-line corners (or detect the tangent lines flanking each freshly minted circular arc from Route 2), pull back along each tangent by $t = \lambda\,r$ with $\lambda \in [1.35,\, 1.53]$ (clamped to $\le 0.45\,L_{\text{seg}}$, falling back to a circular arc when $\lambda \to 1$), and splice Figma’s symmetric 3-segment Bézier-arc-Bézier construction (or a flat-sided superellipse $n=3$ converted to cubics, then `Cu2QuPen`).

---

### C. Starting Parameters & Verification Protocol

**Starting parameters (UPM = 1000, scaled automatically by `upm / 1000`):**
- `R_OUT = 24` font units (test bracket: `18 u`, `24 u`, `30 u`).
- `R_IN = 0` font units (keep concave corners crisp; optionally A/B test `6 u` max, never $> 10\text{ u}$).
- **Per-glyph/contour safety fallback:** Step-down factors `(1.0, 0.75, 0.55, 0.35, 0.0)` whenever erosion drops a contour, merges contours, changes hole count, or loses $> 12\%$ total area.
- `CU2QU_MAX_ERR = 0.5` font units (tight quadratic approximation without point bloat).
- **TrueType hinting:** Strip stale hinting tables (`fpgm`, `prep`, `cvt `) and per-glyph `program` instructions because modified point indices will cause original TrueType bytecode to corrupt glyphs.
- **Metrics:** Recompute `glyf` bounding boxes (`recalcBounds`) and update `hmtx` left side bearings (`lsb = glyph.xMin`) for modified non-empty glyphs.

**Verification suite:**
1. **Topology & counter gate (automated, per glyph):** Compare `(n_outer_contours, n_hole_contours)` before vs. after (via signed `AreaPen` per contour). Assert **zero vanished dots/strokes** (`n_outer_after == n_outer_before`) and **zero closed counters** (`n_hole_after == n_hole_before`). Assert every individual counter hole retains $\ge 90\%$ of its original area.
2. **Stroke weight / ink delta (automated):** Compare total signed area (`AreaPen`) before vs. after. At `r_out = 24 u`, each 90° corner trims $(1 - \pi/4)r^2 \approx 124\text{ u}^2$, so total area should drop by only **1–3%**. Flag any glyph with $> 6\%$ area loss for inspection. Also verify median stem width via Euclidean distance transform (`scipy.ndimage.distance_transform_edt`) on a 1024 px glyph render (delta $\le \pm 2\text{ u}$).
3. **Fitted corner radius check:** On curved segments introduced by opening, compute discrete curvature $\kappa = \frac{|x'y'' - y'x''|}{(x'^2 + y'^2)^{3/2}}$ along sampled points and verify the peak convex curvature satisfies $1/\kappa_{\max} \approx r_{\text{out}} \pm 2\text{ u}$.
4. **In-context LCARS proof sheet:** Render a subset of real console strings (including dense glyphs like 警、备、统、舰、舱、阈、锁、启、闭 alongside Antonio) inside `24 px` pills (`14 px` text), `22 px` bars (`14 px` text), and `44 px` pills (`28 px` text) at **1×, 2×, and 3×** in headless Chromium, inspecting counter openness, stroke evenness, and bilingual harmony with Antonio.

---

### D. Python Sketch (`fontTools` + `skia-pathops`)

Uses only verified APIs from `fontTools` (`TTFont`, `TTGlyphPen`, `Cu2QuPen`, `AreaPen`) and `skia-pathops` (`pathops.Path`, `getPen`, `simplify`, `stroke`, `convertConicsToQuads`, `op`, `PathOp`, `LineCap`, `LineJoin`).

```python
from __future__ import annotations

import pathops
from fontTools.pens.areaPen import AreaPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROUND_STROKE = (
    pathops.LineCap.ROUND_CAP,
    pathops.LineJoin.ROUND_JOIN,
    4.0,  # miter_limit (unused for ROUND_JOIN, required positional arg)
)


def split_contours(path: pathops.Path) -> list[pathops.Path]:
    """Split a pathops.Path into individual closed sub-paths."""
    contours: list[pathops.Path] = []
    current: pathops.Path | None = None
    for verb, pts in path:
        if verb == pathops.PathVerb.MOVE:
            if current is not None:
                contours.append(current)
            current = pathops.Path()
        assert current is not None
        current.add(verb, *pts)
    if current is not None:
        contours.append(current)
    return contours


def topology_stats(path: pathops.Path) -> tuple[int, int, float]:
    """Return (outer_count, hole_count, total_abs_area).

    After simplify(fix_winding=True), outer contours and hole contours have
    opposite signed areas (in TrueType CW-outer / CCW-hole convention,
    AreaPen gives negative area for CW outer contours and positive for CCW holes).
    """
    n_outer = 0
    n_hole = 0
    total_signed = 0.0
    for c in split_contours(path):
        pen = AreaPen()
        c.draw(pen)
        a = pen.value
        if abs(a) < 1.0:
            continue
        total_signed += a
        if a < 0:
            n_outer += 1
        else:
            n_hole += 1
    return n_outer, n_hole, abs(total_signed)


def stroke_band(path: pathops.Path, r: float) -> pathops.Path:
    """Band of half-width r around path boundary using exact round joins."""
    band = pathops.Path(path)
    band.stroke(2.0 * r, *ROUND_STROKE)
    band.convertConicsToQuads()
    return band


def erode(path: pathops.Path, r: float) -> pathops.Path:
    out = pathops.op(
        path, stroke_band(path, r), pathops.PathOp.DIFFERENCE, fix_winding=True
    )
    out.convertConicsToQuads()
    return out


def dilate(path: pathops.Path, r: float) -> pathops.Path:
    out = pathops.op(
        path, stroke_band(path, r), pathops.PathOp.UNION, fix_winding=True
    )
    out.convertConicsToQuads()
    return out


def morphological_open(path: pathops.Path, r: float) -> pathops.Path:
    """Round convex corners to minimum radius r (idempotent where radius >= r)."""
    if r <= 0:
        return path
    return dilate(erode(path, r), r)


def morphological_close(path: pathops.Path, r: float) -> pathops.Path:
    """Round concave corners to minimum radius r (keep small or 0 for Hanzi)."""
    if r <= 0:
        return path
    return erode(dilate(path, r), r)


def round_glyph_path(
    src: pathops.Path,
    r_out: float,
    r_in: float = 0.0,
    max_area_loss: float = 0.12,
) -> tuple[pathops.Path, float]:
    """Apply morphological opening (and optional tiny closing) with safety fallback."""
    base = pathops.Path(src)
    base.simplify(fix_winding=True)
    base.convertConicsToQuads()
    base_outer, base_holes, base_area = topology_stats(base)
    if base_area < 1.0:
        return base, 0.0

    for scale in (1.0, 0.75, 0.55, 0.35, 0.2):
        r = r_out * scale
        try:
            cand = morphological_open(base, r)
            if r_in > 0:
                cand = morphological_close(cand, min(r_in, r * 0.4))
            cand.simplify(fix_winding=True)
            cand.convertConicsToQuads()
        except pathops.PathOpsError:
            continue

        out_outer, out_holes, out_area = topology_stats(cand)
        area_loss = (base_area - out_area) / base_area
        if (
            out_outer == base_outer
            and out_holes == base_holes
            and -0.05 <= area_loss <= max_area_loss
        ):
            return cand, r

    # Fallback: preserve original simplified outline untouched
    return base, 0.0


def round_ttf_font(
    in_ttf: str,
    out_ttf: str,
    r_out_at_1000: float = 24.0,
    r_in_at_1000: float = 0.0,
    cu2qu_max_err: float = 0.5,
) -> None:
    font = TTFont(in_ttf)
    upm = font["head"].unitsPerEm
    scale_upm = upm / 1000.0
    r_out = r_out_at_1000 * scale_upm
    r_in = r_in_at_1000 * scale_upm

    glyph_set = font.getGlyphSet()
    glyf = font["glyf"]
    hmtx = font["hmtx"]

    # Drop stale TrueType hinting tables so bytecode does not corrupt new point indices
    for tag in ("fpgm", "prep", "cvt "):
        if tag in font:
            del font[tag]

    fallbacks = []
    for gname in font.getGlyphOrder():
        if gname == ".notdef":
            continue
        old_glyph = glyf[gname]
        if old_glyph.numberOfContours == 0:
            continue

        sk_path = pathops.Path()
        glyph_set[gname].draw(sk_path.getPen(glyphSet=glyph_set))

        rounded_path, used_r = round_glyph_path(sk_path, r_out=r_out, r_in=r_in)
        if used_r < r_out * 0.99:
            fallbacks.append((gname, round(used_r, 1)))

        tt_pen = TTGlyphPen(glyphSet=None)
        cu2qu_pen = Cu2QuPen(tt_pen, max_err=cu2qu_max_err, reverse_direction=False)
        rounded_path.draw(cu2qu_pen)
        new_glyph = tt_pen.glyph()
        new_glyph.recalcBounds(glyfTable=None)
        glyf[gname] = new_glyph

        advance, _ = hmtx[gname]
        hmtx[gname] = (advance, new_glyph.xMin)

    font.save(out_ttf)
    print(f"Saved {out_ttf} (r_out={r_out:.1f} u, fallbacks={len(fallbacks)})")
```

*Note on CJK subsetting order:* Run this **after** `fontTools.subset` so you only process the few hundred glyphs actually used in the console UI (a few seconds total) rather than 20,000+ CJK glyphs.

---

### E. Risks & Honest Opinion

1. **Legibility risk at 14 px:** At `14 px` CSS (`15.1 px` scaled), complex Hanzi (14–20+ strokes) sit right at the edge of comfortable legibility. Any concave filleting (`r_in > 0`) or aggressive convex rounding (`r_out > 30 u`) erodes sharp diagnostic corners (e.g. distinguishing 己/已/巳, 土/士, 日/曰) and adds anti-aliasing softness on 1× displays.
2. **Typographic clash with Antonio (the biggest design risk):**
   - Authentic LCARS design relies on **deliberate contrast** between *pill-rounded structural chrome* (pills, bars, sweeping elbows) and *razor-sharp condensed grotesque typography* (traditionally Helvetica/Swiss 911 Ultra Compressed; here Antonio). Even Apple’s Dynamic Island keeps its typography sharp (`SF Pro`), reserving concentricity for containers and graphic pills.
   - Because Antonio’s stroke ends are crisp and square, rounding WD-XL Lubrifont’s **stroke terminals** into soft semi-pills will make bilingual labels (`WARP / 曲速`, `ALERT / 警报`) look mismatched—sharp military instrumentation on the Latin side, softer "Yuanti / friendly consumer UI" on the Chinese side.
3. **Honest recommendation:**
   - **I would NOT round all corners of WD-XL Lubrifont aggressively**, and I would avoid the raster blur-and-threshold route altogether. WD-XL Lubrifont *already* has subtle squircle outer turns on structural bends (┐, └, 口), which naturally echoes LCARS elbows while keeping terminals reasonably restrained.
   - **If you still want to test the owner's idea productively, try one of two surgical approaches:**
     1. **Micro-rounding only (`r_out = 18–24 u`, `r_in = 0` via the script above):** Safe, subtle, preserves counters, and gives a faint unified sheen on 2×/3× displays at 24–28 px without turning the font into *Yuanti*.
     2. **Round only *outer structural turns*, leave *stroke terminals* sharp** (via Route 3 vertex filtering): On a stroke end, the cap edge has short length ($\approx w \approx 80\text{–}100\text{ u}$), whereas an outer 90° elbow (e.g., top-right of 口, 国, 门) joins two long edges ($\gg w$). Rounding *only* convex vertices whose two incident segments both exceed $\sim 1.6\,w$ aligns Chinese structural turns with LCARS elbows while keeping stroke ends crisp to match Antonio.
   - **Where you will get far more "Dynamic Island" visual unity:** Apply true Apple-style concentricity ($r_{\text{inner}} = R_{\text{outer}} - \text{padding}$) to **nested UI shapes** (status dots, inner badges, progress fills inside pills), use `$G^2$` continuous corners on the **30 px LCARS elbows** (where the curve difference is actually visible in pixels), and focus typographic tuning on **matching stroke weight, vertical centering, and tracking** between Antonio and WD-XL Lubrifont.

---
**🔍 已为您搜索：** "pyclipper" "JT_ROUND" OR "ClipperOffset" fontTools, "Design dynamic Live Activities" "concentric" OR "corner radius" OR "padding" transcript OR notes, "Dynamic Island" "Live Activities" "consistent margins and concentric placement", "Live Activities" "Dynamic Island" "concentric" site:developer.apple.com, "Skia emits conic arcs for round joins" OR "pathops.Path" "stroke(", "ContainerRelativeShape" "concentric" site:developer.apple.com, "Design dynamic Live Activities" WWDC 2023 concentric Dynamic Island, "The Art of Continuous Corners" OR "RoundedRectangle" "continuous" Apple Bezier curve, "Code for iOS 7 Rounded Rectangles" OR "Art of Continuous Corners" bezier, "Desperately seeking squircles" Figma continuous corners Apple, "LineCap." "LineJoin." "pathops", "fix_winding" "clockwise" "pathops" fontTools, "CALayerCornerCurve" "continuous" site:developer.apple.com/documentation, "gooey effect" Gaussian blur threshold alpha contrast Lucas Bebber CSS-Tricks, "Design dynamic Live Activities" site:developer.apple.com, "Design dynamic Live Activities" "expanded" "concentric" OR "corner radius" OR "margin" OR "TrueDepth", "TTGlyphPen" "Cu2QuPen" fontTools, site:developer.apple.com CALayerCornerCurve continuous cornerCurve, "WD-XL Lubrifont" OR "WDXLLubrifont" UPM OR strokes OR condensed, "The Art of Continuous Corners" bezier apple, "def ttfGlyphFromSkPath" "removeOverlaps.py", "pathops.op(" "PathOp.DIFFERENCE" OR "PathOp.UNION", "Dynamic Island" "alphaThreshold" OR "metaball" SwiftUI Canvas blur

**🌐 来源引文：**
[1] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGJcYTChRjymNK7QHENy_ZhpcGdRt4ME5hfPzCGU7Sr46iCY39LT7ahHy0s90yQPmELCTyResuf1AYNpoleoN7Br7r-oYWeo0l0Htn47udezScOlOkW0EPfajT1UuikjGsyI8UoRbf26_iCGqcIYTjpYkznCnHv1vqYydPGH_9xyC3jSt_-8Xv5Erzsy3kqckkTnpMhlARG0JXGC2rtRSQMHH0th3_RAQFs6qtN8Vf5)
[2] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEru40wvNca6OSIKNMsCgz6znuOQwNWYlyFbKSAyMiMpZ4CK66W1ZfspIIvDeLl8_VeLJVFzNSgvKSO7piy6dgFDJaR9yFGH8qKsoIsRoRlG55kR4o4ZEUUmQQSKD1culCA8957Fmziv9xRCj0_jBLDoCzO606Cu1ge30tl6We4oVLX5GaW0od0vcRqla1RsUBJq9gT2qg-tStxUU-6DrkojwZx85mT9dTC7kRkOiBd)
[3] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQERaw4gO-gHVc7wen2GRCtLRO5yHdErASRxVRIv0jCj3rok9g3dGJSJcIOlISi6R9HNoQ4SgkYyapJ2_I9sbm51SgJ9ezFD0w_u3PF4wF5XBDaCq2U4nZznRI16d_fWh4bR7ys9K3dn)
[4] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEiAOjPzh_EKIcAmMY6Gp5ySxqmS2ltQFCr5g1EL8gKk9vJVALpk5nim-wa2mYBCepjQvAjaNakT8OfnOssOVkJbHHCMAbanU7jjJIRoITYjiOm12s1iIrdke2Ol7YfB-SS9gIOwP153Th0k1hENkTwgUD3Y70=)
[5] [wwdcnotes.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGXsiEiP7u4GurnDL_FHUl-SVmUiczrjkc9Lo1_eJwjbMhMFaY_SxDqVCNqDXRJYehBVCQVDpPxNJ-x3bAi7H1F-G_omstJ94DlvKB320VRpuQ4Kv5pHVIbgu0-DobnsPf1LLYdChs7k_JSR-2oTQWObSaJmx4oRZvqbjwy0tSfw6-lQOZtZw==)
[6] [wwdcnotes.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEWFRBQaSr0OKE3iC1RiBa9sH3cKI_6GO7d5bLTuklXMbsXuLbYWzjqg10LIx_l7rD0q1t6_h5ybtXjkNSr_JjPXdDxtz6Q_7aaz5BIFyyN8d7SJr3Rl8YwOtJKsOuv3dQZcmtUJ-T18lxarESe6WXZFtHZk3n7Sz8=)
[7] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGFtwiD3BPIE6-__cjuFMP2rePWaKX8kjYaKYUYRKegOEF-d3ZMsw_ykpF3e8k9cINdLdivQo1gaj3zXgGqDgHmicn5GxYuVC2GFW1cXERvu-C5B4UevgRCXzwYEJhdDWLxFQ__bPa1P59zAsgR9UP-UqQ9pK4M5qB1bR3XeuUGKNqBUD7dBuzrdtIRLnH0ZeHYkz9T0LCrvKikSjbG2sqaqbuMzTXX__9tdiHX3x11Ug==)
[8] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFygTNHf1ZYnYk-4hZJICqr7oimpVePTM7Bt9ePv1x2_lbtOfiyIOMqVqDDjYwOtmjrSYM9Qg6qsQ9Iwp1uwZVKVVT_hQMsi7nYWaCtCZMuUxcEVI67DTKyq3sm5vqhuSV1YG9cakMlnv8gqsYZgA_48dyTx78lpYny551zuA==)
[9] [wwdcnotes.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHwK01tqPoaJIi8XICNBsZ9dOEJ9KIkcfdhF9OZqnJxfI6VjCu7sJjsLQZKCrLZp9fh2nh8A9cOAqiJQ_PcEJa58peToODJzGMG3xwBriY5Xx5sSEZ97FM9MzuZBxV-6wTExGZBdqpJ8sSvG0xwxOlO9ufwiZwTJkSsi2n-GTyMyVzZukFSHg==)
[10] [wwdcnotes.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHoVDIgj1LIkG3DHD8gpJdJ8Q3uu0p7bNySox2XUnf6bfdW4gnxl46OJaSG9N4fvqwzTIdL6VaRN12eYVDTlsMb853-kIjaz2Z61QLQ6QMh3xKGNTY4OF4yTwvuesLoJiL3gcpCpy5cOBspOlfz5ygV2z8KVqpNyKYqZAMkCysSob0w8b6k6dwweWQ=)
[11] [note.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHNMQ4u_6sUvMLH7kN7vMkANa9YBAR5Y4fFjR6mlIOxDT6872Y87Tn7LB9ssM3NyEiv8e1tmPZTO2mETCQWpOgjvMffI5IQtLh6Dp74xsCv1uVMxxIG1cwPuOUZxliop_U-bCj2cv2CQA==)
[12] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH0nPj7tvWDk_OaComHwjdLqIsYgubqfvlLi3MUGwoBdga-H3SdcIlP1_ZFpYs71nwu-lk3wzZaL5o9mpL0Fsh0ElO90sBHIUmarhZVQFGvlxKIKzv22u03UhKRs5oHCXdAQKN1jmPBcrZ0f-ULqGgsLW9gVG4t5pXYBJteFl0=)
[13] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQG6WFnoa8tpjMcFWwMQa3aKuqZ4Z51_WglygJ2tcu2ZD6-3TCEK3ee7o7yFM4eNw-51m-ypjBeJqW_XWoC2P4UIPgXYFseFf551WTwy5F1mSgxt20ufBfqax7k-FzOtCLAgxVYYr01xpd_Qi44S7vO2RKuRAiANK2mHDw==)
[14] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQG6WFnoa8tpjMcFWwMQa3aKuqZ4Z51_WglygJ2tcu2ZD6-3TCEK3ee7o7yFM4eNw-51m-ypjBeJqW_XWoC2P4UIPgXYFseFf551WTwy5F1mSgxt20ufBfqax7k-FzOtCLAgxVYYr01xpd_Qi44S7vO2RKuRAiANK2mHDw==)
[15] [useyourloaf.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGJ6MoUehSq1vfy2hxFlHUgYox0aM0Z16qDEhXS2qtj6cuLCQ6FSAfygSEFJ7M1jsrKj2NTCwHO7Jy9g-NBlGqO43W8sc96IdqjbuO3CrECoatmWtXhKXOHumJ_HCE5sb-mAq9ehFQqnOwzAg==)
[16] [michaelrowe01.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFszEQnFSifth30BNPW6OKKsIUqd53M9sYGEpf-A-UpkT0Z2gRzd4sx9EWEZ6WjhjrHld-n1jsyHVmSHGT0zp5C8yvUEQRPoUvLs-mMDVUikd0iSIb2RKaUjYKAJnJ7Du8pNzF1HnPSh8VriWnSEL90hw7CU05FS4-XvKE5Tg0=)
[17] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEpbZCWIHmbH0LYdJ03TVkmGIL4Sgjl5zRdGhJ8btbdHNncp3AHsY_OVMfbEp1As-4kZrJEWUAlTbKYgkoUAeThMlk_hFwSZPRiqIsgLuXJ75L-IJn2ImP8kc03w6DFgojXXik=)
[18] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHl8lolk-SZ8a_FI-tRfVS-XQYMQHDTMexwC-rlGSBqV8BFYfY1yLAi7NnP--Unp-RGdSkuyLpXWWnAJfYo30msH9Af1W9zHh87azXuE2JjtNjbIlI4Y3gE8TPbbF2cwlLkBxs=)
[19] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQERzDd89O0f7Te0SzNKIihXqVambq85aLU-jbpjRzNK9qcqAEJk4sMbd8fKJl23VpSTP3TBOfgJiPeyF3EGGfCb9mncwytxFFIV8yUEyGchOcrhoyig0bjdEy52ORYiAkdYjciPfvM6verrxeE=)
[20] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEyA0drHsDbmuQ0zD56CpuJqqLxy2WK0w8YEUjqQgih4-LJ1NyCY7XWE2rayKJi7pL2MueNYb-hNCK7Czj4oU7Ar8pOEin_cJFrQrIsQ4qr-Wqc85zXih6N1s1XrhTnVu_P6cRhghgZfsg0Hw9h1cux3oWbL4nwussK9rq-cStd)
[21] [youtube.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGKQ20Z596i1ni9i2U_dej29FuVjLNzQRpLQ0IpS2WblO6G71OL1OyynccRafObFDPu_DcnAX6j84Z400Q3zTY096oJhVEzbYRYa4jnFsRArfeOu8V2XVk5kxwGaF1iPmtU)
[22] [medium.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFnjm8jsZpIbxq1xB0kpvzknMWehY7u_Y9C10itVZEBAXt54bpPCH6jghKcVH4lpS4p0hoKunSYTchEfi59iUAvLLyMU3O3fOwCP9t0KO_Bh65d0T3HBudt3yYVGp7RhuqxaUy_wSCmXLXdfxP3bVpV7P8Aqji2fZbp6MAd8-Ufng==)
[23] [swiftuiblocks.dev](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGaZtvBvPEGqfpHj2qC-v8-Y4XNtUndpSHh_U3BCOQzeOFUNopfpJUzCAS1N8BNF1UaYrnjBx6IZCfWAeAQJOxUuCaNx3IbPH_CsjYudylDDiQ_yfamJ6PhLqCW17c_F78HxoYS5fcQcZz2BKDgeaTuuUc=)
[24] [robb.is](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFG7dcrtooDvVl1SWXjC5jlaFcXPDkcgMwbCNGA382erHB5tavmHU7MwxVgoS_oQN-d4xAWMeu2nFtT0e6H_pnx3aYtv-rdmncHwSgySUCmFJLFhADPlg==)
[25] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEflnzBkfN19SmcKXR3I_b_Tg3fKFJAwdOGhHNhHFRnPQyfG1xjgMec-0UtW4qEodnsBDKmcFGbZfHtvplnPlfNjk4d1Rb8AtLT2xkZ_5cFSwVQPrKE6AYvf4GmFaO5oOB2sQyOuPXDmpkbz89wlI8epqyhDlALNUzfQdaYRg==)
[26] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFwrOrWTrma1eV5ApAqikAyZ0FD8rR-4fE8dib6AYj6TaC6UZ4tGZOeiVYL7TZNT1SWQpgbIELs3X0Y7L8PI11zJ-iH4oRStWsDhUUiXNdiw97CeVCjADKkvQyFO1gll7-Kdp7Y4BirxfZdB_Dtsl2sfBY=)
[27] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGoKRF6VIS4aYYCZLA9Gtyv3stugYQdTL-6ZN6Fy8IpfX-colU8pZxykgmg_jJyV_l_rM4n2c6Z6hbXGrYO3l55taEjb5XOIOPMnVrhsiYkNBJXu5DedO8H3hg7n7gw3ck6zQu-hXDhjsv0QXuC9jdIqjdiJ6gTjDrBOMLCtbUgDGbCv5ypkDXI)
[28] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGuBnL3CKGvs5yg94S6gsXR33QnJ6uu5RxVkoyG4OHwB1PlSkohtv3FtUeOjY3a3o8TEyVoYwWCnP26q6CYBtxVF7yOPy9Evix7Up5SBaoHjIMdprNL-udVLSvGOJK0wRCpoOyGyuuWUF_HiNyHFAXfVtJqcoaEZluhwaH_R_B0z4VIIeE7)
[29] [david-smith.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFfU4hexyySQHbg7Z3sQ9uLV3mZSAOJXtMExgv8kz5OMYPKWkzZbFV6Dm0jsf_WBn8PmVTuwLl1XuEeuma0cpYuIKBbECIdkVV-_MTm5vVuvrMHUJFjfHBbYsCvaMGb4WlcLyizIcO5aJIq4EtFgtMjgjU=)
[30] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEfw9bvo_BTxaNa532JvKeeMb-RF7PwlnKDKem7VB_PLcL_kr4iWqsbbW5mao60difpUo4bUdnOMoem4kl9MB53KhSoQwN_K60vHdwjN_iKH2ZQIxSPe4Lsrs24PxtOus_HJBq2)
[31] [reddit.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHDCAsTCg0ar0mrY0e6zU4Hw4UUmxnD4HqVW134pi7EhcaFvWocZDx_HGwTVZorJxsstvACE11kKYGFZseR1V0jcISELYe2X6DKkaap7O-aHfw0u9KdNSA42Xih2W61MIixkW_f-ylkP1mrhaRJnhdpV0WjQ1lswZ0Td-5sqTuRfOmFixeIP0MkbFZYbd_nqMjfrA==)
[32] [youtube.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF_RApi5W881OnTsWuRckLq3Ha10TwUPpMgPLwHM_f8UzWRCPjEselcOC9pdat3FZNbG7O56G3DGK36ysVqaEJ5phBOWZZhA3olDz2hNKO1lPj298lcE-5V56VFkJiPcvU=)
[33] [paintcodeapp.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGkBRXjrGVkJu8cXniw_zmNISWjk3SH42eSRWI8WkUPi5lASmvOJEsn3Nz5ZSMWZtxiN3YWpHbSv5qF-HmFfRXsz8lD4dHTwbphSp_vllDpAyY2bb7YNpzin4VZNFQoUDekt_CelnlRSUI46X0xKFmadFqDcrUXp8M=)
[34] [linebender.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFilVwsGb5bCiLZg4c88BCYruIyViOwcrySCZFNl29AqIVfcKnkw1WD1jJBp3nAsxxRqfs36tJ_mfvuem8P94rAmBaDl_RS5_w0zEreYK1HhGmuQMHrtkI7tGO3V6DzK0Nk)
[35] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFldy6AHjLCRrjY5fLsysTlJeKCCQhJ9n_mrHFNjcsr1-jpnLSn7skWY_JZFbb4H2RSEZdaLbxFxQsq7FPxeKvN10xMPQ6E30c49p65wJApixx6s0bRvwuG32vVHbybILRc4_s03A==)
[36] [webflow.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFCsdOBQFTySuTKHlvKKm3FOXoUjy8SjiP8qcE3Rt80a7hNxX051XcA6vxIvKu46ElQv-05wqWKky2dZTZ4gg1-76Nd2GpIS6Rit9wnXpOH25lHVIMZAR71sPvIX5RPA1kn4wkGBc4Kq1-T)
[37] [observablehq.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEvbIx9cLC30dbm-rNZxABEMHBSk80NAGx9DC8rFmxCgThN7G0Ozdit3MHC6V_isC2Spp3rOZQ1bDHXpXxr00b8nO_V2U7kN6wku2CggfI56-4zu9LksIMV70aUzp3b5VVealH94ZqT2vwb)
[38] [roomzer.dev](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF2DoKhLpBhatvAmVlAqfoxRIMy4pPat-LU3bXQ1OEHndGZgsYfzvICHgMU80yf7Sqoohvudvp4stsGIbXnoXABLFFrgyOS_3vfKxXPd_Qkrcv22ly8mW-jQTWMZF4IZ1JqttXVUIU=)
[39] [stackoverflow.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFbPNNU9nUtTatE1HJiaXro4DJ_RvWPPBXg-cVlOZD8qijx6gHWZ4o3gloe3IziohC2RVr2O0uce7ayLwxW0PEMk0fWwb7-0Nzz1FDqqqauRte9Zl41jjcA21X0vKnN1QdipWxaBgKj9_S0UomaMgR4MO5j3zZ8YVogGSP0AMcKxBm-Q6xhpDzdGNiHyQ==)
[40] [linebender.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEfptrjLngBSugJHGJ39zhCc6w0LqzO2ssSJn9wpj3ETZvMSBVUaFnyN9BWeJHlzlPIHj73LSQD7Ie4l1k4nm-A-0U48xlWh8F6UKXuFUygx_2j2XD3JqqcWu0lLcxLwnED)
[41] [linebender.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEVVvCDuutXSV1ULfbVBtA9XyArWiLhULxLbMXjEkaMTz6AyLqi76GW8lk_tGJtNu9_hQKrr08LivSPTn8e1eDySy_mvQpuxbfCh7QPUKWsfyi2hB9tnkVB91Yv4wWHHSjb3Q==)
[42] [linebender.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEfptrjLngBSugJHGJ39zhCc6w0LqzO2ssSJn9wpj3ETZvMSBVUaFnyN9BWeJHlzlPIHj73LSQD7Ie4l1k4nm-A-0U48xlWh8F6UKXuFUygx_2j2XD3JqqcWu0lLcxLwnED)
[43] [linebender.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEfptrjLngBSugJHGJ39zhCc6w0LqzO2ssSJn9wpj3ETZvMSBVUaFnyN9BWeJHlzlPIHj73LSQD7Ie4l1k4nm-A-0U48xlWh8F6UKXuFUygx_2j2XD3JqqcWu0lLcxLwnED)
[44] [css-tricks.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGT3K6vC2Jb67huKHpXpFsCzV1eMqiS9fyN4qEiQ1f-b4aN8XJqh3It9bCma6WULKujByJhooif5MOKXlb6co1H4fH8FOKD0k1s3QxAWM5zlKdL4tyFyii9Ad8=)
[45] [github.io](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFnKgi38aAiRkarqOioCP9MEgTHjAeabdvt2_nAIxyLnv3gpKVkFKIiPAvOxfSPQ4HgTIkzMSs_tgCRB_HIYzH_55d2SM5ocG08hjKh0sXmATLcYZO7U7poOKBTE-XVT4uxwpGj8qJZWQ==)
[46] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHG5zTpF4fJdEIs83SobS4UsbdjX_8rkWGZp9uf4hUrtZJmLePei0Ab0ai10yVuIQbzdbpFzXHVaglLzSoqglgu0BYEytas3gffU4mj_sJUvXgy_9x4v8FkK6bd)
[47] [readthedocs.io](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHYX7TFQBV1WlBg6y8BGSK-fYYWn0AVeuVmX_TItqSJAkoSa5IuFD_qRV8R7t_iRumGnprOj6eRTPBniapws9gDcydT_pt0yw5pOeY-msIULdqSBJbgR_bVe6JAb-mrRnMVQV3IPwleS_oeWM_3eX2-iz7I)
[48] [readthedocs.io](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEePRP5w2QN_qjt-hLp1KKyyeVz0rsRNkJb-bsUacGnwXIUmM2P8JRNDaIg_SgGEBGXNhecJMY9mXXKBkRcx2lSGYsquoJGrIE-0hRsAGGzoB7yEyNCZZHyUhHqYaI2qnUigntQA8MdUMocG_WraOfCFCq0o4c=)
[49] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFXxueSphQt5GQNtl_iWmMyQvgsV7RK8BysJsOhJS6dp2m10ble40IJdtrv0RQ4_gQ4kjj3kCLKz18kDOttTgFRSRUccdR0uXf394NnIaBaw2NJoQiXU8PYtpNFTgqzWavvPARCOKdiODyndHy0cx9FBAAZRqgU1zDkkKV9ycGZ4S3O4o2dHkkX9sraOQ==)
[50] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFbeFMn2Ntyx47qi9gegNA_gkXMXbIFg2IOendEoKZ1NBBkT2r8XaO9oaTGiOeN8ed5GwchjlmnNcvvJBp7coOhkNeHAHb-AF4acQTM44Unh4ZJHNpguIQddeUVSEg1r8HFvsUOBqpTNAC1piuBXFGQgZkHvk4SJkB7HR1roSIDts5SululyVMqgyQRMw==)
[51] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFa9DSF5MmPWpE6-ldT0oG6zZbxPPeT2VLA4zqJf2bV9Vt0-5qEef-PSFYYGvo8QmBU3IwJ56lc_sDa-BpTdzCzoxTrr2tZwPDHQn45JpJcz2Fxhlsptm5AXe1In1z6jWCCfxsUN3oDncvspNSAuU7VhLEyzcWm5shN)
[52] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQExwqT5NVZdCPHrzrWNWQr7XMTKpNlJsZJi7NGTiRz3hPvHCXG3P_DMPXZrouKKmv39wGe8IhaNI_rxBqFaaWdl2RFfnVSbGkzHNKyUkhZuRcSzQTr09JdzANhJ6IlNqP9RHzdyYLRJ_si6NSB3Iv_1eyExesZyJOzv)
[53] [minus-ze.ro](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFDNpY47B_NSfMvzWZ2_uBkRwDnZargtqUYLTtssilmVqSrPCaYritdfQCXVIDtb1liDcEjtsZoyW1Wjm_KMK4mWbpZC9NPpSfs3vVpmG8ejlTcFJlfy04j9Wqjm-imuY-ETn-uJjZTwcURLaY36nQ1Hh66KxvhEnilLtONKdj4N07umzU=)