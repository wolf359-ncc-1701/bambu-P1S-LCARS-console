## Part 1: Research Findings (Documented Facts vs. Inferences)

### 1. Apple’s Dynamic Island & Live Activities Design Material

* **Shape, Presentations, and Margins (Documented):**
  * In the *Live Activities* Human Interface Guidelines (`https://developer.apple.com/design/human-interface-guidelines/live-activities`) and *Displaying live data with Live Activities* (`https://developer.apple.com/documentation/ActivityKit/displaying-live-data-with-live-activities`), Apple defines three Dynamic Island presentations: **compact** (leading and trailing views flanking the TrueDepth camera), **minimal** (one attached and one detached circular/oval bubble when multiple Live Activities are active), and **expanded**.
  * Apple’s HIG states that the standard margin width for expanded Dynamic Island and Lock Screen Live Activity presentations is **20 points**, while allowing tighter margins for graphics or buttons (in the related *Widgets* HIG, Apple cites **11 points** for tighter content groupings).
  * *Third-party measurements (not stated as raw numbers in the HIG snippets above):* Design-system breakdowns of Apple’s *Live Activities Template* (published on Apple Design Resources, `https://developer.apple.com/design/resources/`) report compact Dynamic Island dimensions around **126 × 37 pt** (with **18.5 pt** end radius, or 36 pt height in early summaries) and minimal circular bubbles at **37 pt** diameter, with expanded Lock Screen/Island heights up to **144–160 pt**.
* **Concentric Corners ("Concentricity") and Alignment (Documented):**
  * Apple’s *Live Activities* HIG explicitly instructs designers to *"Coordinate the corner radius of your content with the corner radius of the Live Activity"* and *"Keep content compact and snug within a margin that's concentric to the outer edge of the Live Activity"*.
  * On the implementation side, the HIG points to SwiftUI’s `ContainerRelativeShape` (`ContainerRelativeShape | Apple Developer Documentation`). Beginning in iOS 26, Apple added `ConcentricRectangle` and `containerShape(_:)`, where SwiftUI’s concentricity rule is documented as `container corner radius = inner corner radius + distance between corners` (i.e., $r_{\text{inner}} = \max(0, R_{\text{outer}} - \text{padding})$). In iOS 27, `GeometryProxy.concentricCornerRadii` exposes those resolved radii directly.
  * **The Blur Alignment Trick (Documented by Apple):** Both the *Live Activities* HIG and WWDC23 Session 10194 (*"Design dynamic Live Activities"*, `https://developer.apple.com/videos/play/wwdc2023/10194/`) explicitly suggest **blurring nonrounded content in your drawing tool** so you can visually judge its optical mass (centroid) and position it concentrically inside the rounded Dynamic Island perimeter. Notice that Apple recommends blur here as a *static layout/alignment aid* for unrounded content (like text or icons), not as a command to blur/round the typography itself.
* **The Expanding / Merging "Metaball / Gooey" Animation (Third-Party vs. Apple):**
  * **Documented by Apple:** Apple describes the Dynamic Island qualitatively as having *"shape-shifting animations"* and *"fluid and interactive"* motion, and WWDC23 Session 10194 discusses spring physics, hugging the sensor in expanded views, and using blur/opacity for *"content replace"* transitions. Apple **does not** publicly document a Gaussian-blur-plus-alpha-threshold ("metaball" or "gooey") shader as the mechanism behind the Dynamic Island’s morphing/merging silhouette.
  * **Third-party attribution / inference:** Describing and implementing the Dynamic Island’s merging/splitting pill animation as a **"metaball"** or **"gooey" blur-and-threshold effect** comes from third-party tutorials and UI engineers recreating the effect in SwiftUI `Canvas`, React Native Skia, Jetpack Compose, and CSS/SVG. Whether Apple internally uses a thresholded blur shader or parametric vector/spring geometry is an external inference, not a documented Apple specification.

---

### 2. Apple’s "Continuous Corners" vs. Circular Arcs

* **Documented API:** Since iOS 13, Core Animation exposes `CALayerCornerCurve.continuous` (`https://developer.apple.com/documentation/quartzcore/calayercornercurve`, set via `layer.cornerCurve = .continuous`) as an alternative to `.circular`; `UIBezierPath(roundedRect:cornerRadius:)` had already been emitting continuous corners since iOS 11.
* **Geometry ($G^1$ vs. $G^2$ Continuity):**
  * A standard circular corner (`border-radius`, `.circular`) transitions abruptly from a straight edge (curvature $\kappa = 0$) to a quarter-circle ($\kappa = 1/R$). That join is **$G^1$ (tangent) continuous** but **$G^2$ (curvature) discontinuous**, creating a subtle visual "kink" where the arc begins.
  * Apple’s continuous corner (popularly called a "squircle") eases curvature gradually along the edge before reaching the tightest part of the corner, achieving **$G^2$ (or near-$G^2$ Bézier) curvature continuity**.
* **What Is Known from Reverse-Engineering:**
  * Analyses of iPhone X hardware/UI corners by Brad Ellis and Figma’s *"Desperately seeking squircles"* engineering work established that Apple’s curve is **not** a pure global superellipse ($|x/a|^n + |y/b|^n = 1$) across the entire edge, but a **piecewise cubic-Bézier corner-smoothing construction** where the curve starts farther back along the straight side than the nominal radius $R$ and ramps smoothly into the corner.
  * Figma’s **60% corner smoothing** preset (adopted as the iOS preset in Figma, `figma-squircle`, and Electron’s `-electron-corner-smoothing: 60%`) closely matches Apple’s `.continuous` curve and iOS app icon mask (whose nominal radius is ~22.2–22.37% of side length).
  * *Inference for LCARS:* Note that a full semicircular pill end ($R = H/2$) has no straight vertical end segment, only top/bottom horizontal transitions into the $180^\circ$ end cap; $G^1$ vs. $G^2$ differences are most visible at $90^\circ$ corners (like LCARS 30 px elbows, rectangular bars, and glyph corners).

---

### 3. The Classic "Gooey / Metaball" Technique (Gaussian Blur + Threshold)

* **Mechanism:** Popularized for SVG/CSS by Lucas Bebber (*The Gooey Effect*, CSS-Tricks, 2015), the technique applies `<feGaussianBlur>` to a shared alpha mask and follows it with `<feColorMatrix>` (e.g., alpha row `0 0 0 18 -7`, computing $\alpha' = \text{clamp}(18\alpha - 7, 0, 1)$).
* **Why It Rounds and Fuses Shapes:**
  * Convolving a binary shape $I(x,y) \in \{0,1\}$ with an isotropic Gaussian $G_\sigma$ yields a $C^\infty$-smooth scalar field $u = I * G_\sigma \in [0,1]$.
  * Extracting the level set $u(x,y) \approx 0.5$ (or $7/18 \approx 0.39$ in the `18 -7` matrix):
    * Along an isolated straight edge, $\Phi(0) = 0.5$, so the boundary does not move.
    * At a **convex** corner, missing foreground mass outside the corner lowers $u$ near the tip, pulling the $0.5$ contour smoothly inward into a $C^\infty$ rounded curve whose effective radius scales linearly with $\sigma$.
    * At a **concave** corner or between two nearby shapes, foreground mass from both sides sums together, pushing the $0.5$ contour outward across the gap to form a smooth, tangent-like "gooey" bridge.
  * *Critical mathematical caveat for typography:* When a stroke or counter is narrower than $\sim 3\sigma$, the Gaussian tails from opposite walls overlap. Thin strokes erode and break; narrow counters bridge shut.

---

## Part 2: Design

### A. The Rounding Rule

Literal concentricity ($r_g = R - \text{padding}$) breaks down for typography inside a pill:
* A 24 px pill has $R = 12\text{ px}$; a 14 px label (15.1 px at 1.08×) inside it has $\text{padding} \approx 4.5\text{ px}$. Literal subtraction gives $r_g = 7.5\text{ px}$—which is **2.5×–5× wider than the glyph’s entire stroke** (~1.5–3 px)!
* Furthermore, one static font file in font units (`unitsPerEm = 1000`, read dynamically from `head.unitsPerEm`) must serve pills of multiple heights (22 px bar, 24 px pill, and labels up to 28 px).

**Proposed Rule — Proportionally Calibrated Corner Radius:**
Instead of matching *absolute* pixel radii, match the **dimensionless corner-to-thickness ratio** across scales (just as Apple’s icon corner radius is ~22.3% of icon width across all icon sizes):

$$r_g = \text{round}\!\Big(\min\!\big(r_{\max},\; k \cdot W_{\text{stem}}\big)\Big)$$

where $W_{\text{stem}}$ is the median straight stroke width of the condensed CJK face in font units (typically ~95–130 u at UPM 1000 for condensed display faces like WD-XL Lubrifont; measure empirically on `一` / `十`), and **$k \in [0.20, 0.30]$** (recommended start: **$k = 0.25$**).

Equivalently, anchored to a reference label inside a 24 px pill ($S_{\text{eff}} = 16\text{ px} \times 1.08 = 17.28\text{ px}$, where the target sub-pixel corner arc is $r_{\text{px}} \approx 0.45\text{–}0.55\text{ px}$, or ~4% of $R = 12\text{ px}$):

$$r_g = \frac{r_{\text{px}}}{S_{\text{eff}}} \times \text{UPM} \approx 26\text{–}32\text{ u} \quad (\text{at UPM } 1000)$$

**Trade-off:**
* At $k \approx 0.25$ ($r_g \approx 28\text{ u}$), every stroke end retains a flat face of $0.5\,W_{\text{stem}}$ between its two corners—preserving crisp square/condensed structure next to Antonio while visibly softening corners at 20–28 px.
* Pushing toward $k = 0.50$ ($r_g \approx 55\text{–}60\text{ u}$) creates full semicircular pill-ends on strokes, matching the pill’s $R = H/2$ ratio literally, **but** destroys CJK legibility at 14 px and turns the glyphs overtly bubbly. One static font cannot be pixel-concentric to every pill height; $k \approx 0.25$ is the best single-font compromise.

---

### B. Algorithm Comparison & Recommendation

*API note before comparing:* Python’s `skia-pathops` wraps Skia’s **PathOps** boolean engine (`simplify`, `op` with `UNION`/`INTERSECTION`/`DIFFERENCE`/`XOR`)—it does **not** expose Skia’s `SkPaint::getFillPath` stroke-offsetting API. Vector morphological offsetting in Python therefore requires `pyclipper` (`PyclipperOffset` with `JT_ROUND`, polygonal) or `shapely.buffer` (polygonal).

| Criterion | 1. Raster (Blur $\sigma$ + Threshold 0.5 + Potrace) | 2. Vector Opening/Closing (`pyclipper` / `shapely` $\pm r$) | 3. Direct Bézier Corner Filleting (+ `skia-pathops` cleanup) |
| :--- | :--- | :--- | :--- |
| **Tangency guarantee** | Continuous level set is $C^\infty$, but raster quantization + Potrace `alphamax` / `opttolerance` re-introduces fitting error and wavy stems. | Exact $G^1$ circular-arc geometry in theory, but `pyclipper`/`shapely` flatten curves into polylines (faceted arcs). | **Exact $G^1$ tangency** (or $G^2$-continuous squircle ramp); straight stems and original curves remain untouched. |
| **Convex vs. concave corners** | Rounds **both** symmetrically; concave junctions form gooey "webbing" that clogs tight CJK strokes. | Separated: opening ($-r$ then $+r$) rounds convex only; closing ($+r$ then $-r$) rounds concave only. | **Independent per-corner control** (`r_convex` vs. `r_concave`); can keep inner junctions sharp or minimally relieved. |
| **Stroke weight & counters** | Thins strokes with width $\lesssim 3\sigma$; bridges/closes tight counters. | Preserves weight on wide stems, **but** any stem thinner than $2r$ is erased by $-r$ erosion; closing fills holes $< 2r$. | **Zero weight change**; local clamping prevents self-intersection so counters never collapse. |
| **Small details (dots `丶`, ticks)** | Shrink or vanish when feature size $\lesssim 2\sigma$. | Completely deleted if minimum width $< 2r$. | **Preserved**: local trim limit automatically scales down the fillet on short segments. |
| **Point count / file size** | High (many fitted cubics $\to$ even more quadratics via `Cu2QuPen`). | Very high (all curves + round joins flattened into dense polylines). | **Minimal**: only 2–4 extra quadratic points per rounded corner; smallest TTF subset. |
| **Determinism** | Deterministic for fixed grid, but sensitive to sub-pixel raster alignment unless heavily oversampled. | 100% deterministic (integer grid in `pyclipper`). | **100% deterministic** and analytically repeatable. |

**Recommendation: Route 3 — Direct Bézier Corner Filleting** (preceded by `skia-pathops` `simplify()` to merge any overlapping stroke primitives, and finished with `Cu2QuPen` into `TTGlyphPen`).

**Crucial WD-XL Lubrifont detail:** Because WD-XL Lubrifont *already* has rounded-rectangle ("squircle") corners, many outer corners are already short Bézier arcs rather than single sharp vertices. Route 3 lets you guard against **double-rounding** by skipping vertices adjacent to short segments ($L < 15\text{ u}$) or small existing corner arcs—something raster blur and morphological opening/closing blindly re-erode.

**How to get Apple-like continuous ($G^2$) corners instead of plain circular arcs:**
A single cubic Bézier corner cannot have zero curvature at its endpoints while bowing cleanly into a $90^\circ$ arc, because $\kappa(0) = \frac{2}{3}\frac{\|(P_1 - P_0) \times (P_2 - P_1)\|}{\|P_1 - P_0\|^3}$. To construct an Apple/Figma-style continuous corner (with smoothing parameter $s \approx 0.60$):
1. Pull the entry/exit anchor back further along each straight leg from the circular setback $d$ to $p = (1 + s)\,d$.
2. Place a **3-segment cubic chain** per corner:
   * **Entry cubic** from $A_{\text{in}}$ to $B_{\text{in}}$: keep $P_0, P_1, P_2$ **collinear** along the incoming tangent (so $\kappa(0) = 0$ at the straight-stem join, giving true $G^2$ curvature continuity!), and bend $P_3 = B_{\text{in}}$ smoothly toward the corner.
   * **Middle cubic** from $B_{\text{in}}$ to $B_{\text{out}}$: a tighter circular-arc cubic spanning the middle turn.
   * **Exit cubic** from $B_{\text{out}}$ to $A_{\text{out}}$: mirror of the entry cubic ($P_1, P_2, P_3$ collinear along the outgoing tangent so $\kappa(1) = 0$).
3. Pass the cubic contour through `Cu2QuPen(..., max_err=0.5)` to emit TrueType quadratics into `glyf`.

---

### C. Starting Parameters & Verification

**Starting Parameters (normalized to `UPM = 1000`; scale by `upem / 1000` if different):**
* `r_convex = 28` u (sweep range `22–38` u; $\approx 0.42\text{ px}$ at 14 px × 1.08, $\approx 0.85\text{ px}$ at 28 px × 1.08).
* `r_concave = 0` u (try `0` first; max `8` u if slight ink-trap relief is desired).
* `smoothing = 0.60` (Apple/Figma iOS continuous-corner preset; set `0.0` for plain circular fillets).
* `min_turn_deg = 20.0` (only fillet corners with turning angle $\ge 20^\circ$).
* `min_seg_len = 15.0` u (do not re-round micro-segments belonging to WD-XL Lubrifont’s existing squircle corners).
* `max_trim_ratio = 0.42` (clamp setback $p \le 0.42 \cdot \min(L_{\text{in}}, L_{\text{out}})$ so adjacent corners never collide).
* `cu2qu_max_err = 0.5` u (slightly tighter than `UPM / 1000 = 1.0`).

**Verification Protocol:**
1. **Corner radius & tangency audit:** On processed test glyphs (`一`, `口`, `警`, `艦`, `電`), fit circles/curvatures to the inserted fillets and assert unconstrained $90^\circ$ corner radii fall within $\pm 5\%$ of `r_convex` (circular mode) and tangent mismatch at joins is $< 0.5^\circ$.
2. **Counter & topology check:** Compare contour counts and `AreaPen` signed areas before/after. Verify every negative-area counter (holes in `口`, `日`, `目`, `田`, `國`) survives with $\ge 95\%$ of its original area and `pathops` reports zero self-intersections.
3. **Stroke-weight invariance:** Measure horizontal and vertical stem thicknesses on `一`, `十`, `工`, `三` via horizontal/vertical ray crossings before/after; median stem width must change by $\le 1\text{ u}$ (integer rounding only).
4. **Pixel proofs at 14 px and 28 px (1× and 2× DPR):** Rasterize with `fontTools.pens.freetypePen.FreeTypePen` or `uharfbuzz` + headless Chromium inside actual 24 px pills and 22 px bars paired with Antonio (1.08× scale, vertically centered). Inspect CJK counter legibility at 14 px and corner-family cohesion at 28 px.

---

### D. Python Sketch (Route 3 on a TTF `glyf` Font)

All imports and calls below use verified `fontTools` (`RecordingPen`, `Cu2QuPen`, `TTGlyphPen`) and `skia-pathops` (`pathops.Path`, `getPen`, `simplify`, `draw`) APIs:

```python
import math
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
import pathops


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1])


def _add(a, b):
    return (a[0] + b[0], a[1] + b[1])


def _mul(a, s):
    return (a[0] * s, a[1] * s)


def _norm(v):
    d = math.hypot(v[0], v[1])
    return (v[0] / d, v[1] / d), d


def _contour_signed_area(pts):
    area = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        area += x1 * y2 - x2 * y1
    return 0.5 * area


def _split_commands_into_contours(commands):
    contours = []
    cur = []
    for op, pts in commands:
        if op == "moveTo":
            if cur:
                contours.append(cur)
            cur = [(op, pts)]
        elif op in ("closePath", "endPath"):
            cur.append((op, pts))
            contours.append(cur)
            cur = []
        else:
            cur.append((op, pts))
    if cur:
        contours.append(cur)
    return contours


def _corner_fillet_cubics(p_prev, p_corner, p_next, radius, smoothing=0.60, max_trim_ratio=0.42):
    """
    Replace sharp vertex (p_prev -> p_corner -> p_next) with either a circular
    cubic arc (smoothing=0) or a 3-cubic G2-like continuous corner (smoothing>0).
    Returns (entry_pt, exit_pt, list_of_cubic_tuples) or None if skipped.
    """
    u_in, len_in = _norm(_sub(p_corner, p_prev))
    u_out, len_out = _norm(_sub(p_next, p_corner))
    if len_in < 1e-3 or len_out < 1e-3:
        return None

    dot = max(-1.0, min(1.0, u_in[0] * u_out[0] + u_in[1] * u_out[1]))
    turn_angle = math.acos(dot)  # exterior turning angle in (0, pi)
    if turn_angle < math.radians(20.0) or turn_angle > math.radians(175.0):
        return None

    # Circular trim distance along each leg: d = r * tan(turn_angle / 2)
    d = radius * math.tan(turn_angle * 0.5)
    p = d * (1.0 + smoothing)

    max_allowed = max_trim_ratio * min(len_in, len_out)
    if p > max_allowed:
        if max_allowed < 2.0:
            return None
        scale = max_allowed / p
        p *= scale
        d *= scale

    entry_pt = _sub(p_corner, _mul(u_in, p))
    exit_pt = _add(p_corner, _mul(u_out, p))

    if smoothing <= 0.0:
        # Single circular-arc cubic approximation
        k = (4.0 / 3.0) * math.tan(turn_angle / 4.0) / math.tan(turn_angle / 2.0)
        c1 = _add(entry_pt, _mul(u_in, p * k))
        c2 = _sub(exit_pt, _mul(u_out, p * k))
        return entry_pt, exit_pt, [(c1, c2, exit_pt)]

    # Continuous-curvature (G2-like) 3-cubic corner:
    # Entry/exit cubics keep P0, P1, P2 collinear along the straight leg (kappa=0 at join).
    b_in = _sub(p_corner, _mul(u_in, d * 0.65))
    b_out = _add(p_corner, _mul(u_out, d * 0.65))

    # Entry cubic: entry_pt -> b_in (P1 & P2 lie on incoming line -> kappa(0) = 0)
    e_p1 = _add(entry_pt, _mul(u_in, (p - d * 0.65) * 0.45))
    e_p2 = _sub(b_in, _mul(u_in, d * 0.25))

    # Middle cubic: b_in -> b_out
    k_mid = (4.0 / 3.0) * math.tan(turn_angle / 4.0) / math.tan(turn_angle / 2.0)
    m_p1 = _add(b_in, _mul(u_in, d * 0.65 * k_mid))
    m_p2 = _sub(b_out, _mul(u_out, d * 0.65 * k_mid))

    # Exit cubic: b_out -> exit_pt (P1 & P2 lie on outgoing line -> kappa(1) = 0)
    x_p1 = _add(b_out, _mul(u_out, d * 0.25))
    x_p2 = _sub(exit_pt, _mul(u_out, (p - d * 0.65) * 0.45))

    return entry_pt, exit_pt, [
        (e_p1, e_p2, b_in),
        (m_p1, m_p2, b_out),
        (x_p1, x_p2, exit_pt),
    ]


def round_contour_commands(contour, r_convex, r_concave, smoothing, min_seg_len):
    """
    Rounds corners between lineTo segments (preserving existing curves & short
    already-rounded segments). Assumes TTF winding (CW outer = ink on right).
    """
    segs = []
    start = contour[0][1][0]
    cur = start
    for op, pts in contour[1:]:
        if op == "lineTo":
            if pts[0] != cur:
                segs.append(("line", cur, pts[0]))
                cur = pts[0]
        elif op in ("curveTo", "qCurveTo"):
            segs.append((op, cur, pts))
            cur = pts[-1]
        elif op == "closePath":
            if cur != start:
                segs.append(("line", cur, start))
            break

    n = len(segs)
    if n < 3:
        return contour

    # Determine if ink is on the right (standard TTF outer CW / inner CCW after simplify)
    # Check each vertex where two line segments meet
    fillets = {}
    for i in range(n):
        s_in = segs[i]
        s_out = segs[(i + 1) % n]
        if s_in[0] != "line" or s_out[0] != "line":
            continue
        p_prev, p_corner, p_next = s_in[1], s_in[2], s_out[2]
        v_in = _sub(p_corner, p_prev)
        v_out = _sub(p_next, p_corner)
        if math.hypot(*v_in) < min_seg_len or math.hypot(*v_out) < min_seg_len:
            continue  # guard against WD-XL Lubrifont's existing squircle micro-segments

        cross = v_in[0] * v_out[1] - v_in[1] * v_out[0]
        # Under CW-outer TTF winding, right turn (cross < 0) is convex ink corner
        r = r_convex if cross < 0 else r_concave
        if r <= 0:
            continue
        res = _corner_fillet_cubics(p_prev, p_corner, p_next, r, smoothing=smoothing)
        if res is not None:
            fillets[i] = res

    if not fillets:
        return contour

    # Rebuild contour commands
    out = []
    first_pt = fillets[n - 1][1] if (n - 1) in fillets else segs[0][1]
    out.append(("moveTo", (first_pt,)))
    for i, seg in enumerate(segs):
        kind = seg[0]
        if kind == "line":
            end_pt = fillets[i][0] if i in fillets else seg[2]
            out.append(("lineTo", (end_pt,)))
        else:
            out.append((kind, seg[2]))
        if i in fillets:
            for c1, c2, p3 in fillets[i][2]:
                out.append(("curveTo", (c1, c2, p3)))
    out.append(("closePath", ()))
    return out


def round_ttf_font(in_ttf, out_ttf, r_convex=28.0, r_concave=0.0, smoothing=0.60):
    font = TTFont(in_ttf)
    upem = font["head"].unitsPerEm
    scale = upem / 1000.0
    r_cv = r_convex * scale
    r_cc = r_concave * scale
    min_seg = 15.0 * scale

    glyf = font["glyf"]
    glyph_set = font.getGlyphSet()

    for gname in font.getGlyphOrder():
        glyph = glyf[gname]
        if glyph.numberOfContours == 0:
            continue

        # 1. Decompose & merge overlapping strokes via skia-pathops
        sk_path = pathops.Path()
        glyph_set[gname].draw(sk_path.getPen(glyphSet=glyph_set))
        sk_path.simplify()

        # 2. Record clean contours
        rec = RecordingPen()
        sk_path.draw(rec)
        contours = _split_commands_into_contours(rec.value)

        # 3. Round corners & convert cubics -> TrueType quadratics -> TTGlyph
        tt_pen = TTGlyphPen(None)
        qu_pen = Cu2QuPen(tt_pen, max_err=0.5 * scale, all_quadratic=True)
        for contour in contours:
            rounded = round_contour_commands(contour, r_cv, r_cc, smoothing, min_seg)
            for op, pts in rounded:
                getattr(qu_pen, op)(*pts)

        glyf[gname] = tt_pen.glyph()

    font.save(out_ttf)
```

*(Production hardening note: `sk_path.simplify()` can occasionally fail on floating-point coordinates—as noted in `fontTools.ttLib.removeOverlaps`, wrap `simplify()` in a fallback that rounds coordinates to integers if it raises `pathops.PathOpsError`; also consider `pathops` winding verification if a source font uses non-standard winding.)*

---

### E. Risks & Honest Opinion

1. **Legibility at 14 px:**
   * At 14 px (15.1 px after 1.08× scaling), dense CJK characters (12–20+ strokes) have strokes ~1.5 px wide and counters ~1–2 px wide.
   * **Never round concave junctions aggressively** (`r_concave` should stay `0` or near-zero): rounding inner corners creates dark "webbing" in tight corners that causes adjacent horizontals/enclosed boxes to bleed together under subpixel anti-aliasing.
   * **Double-rounding risk:** Because WD-XL Lubrifont *already* ships with rounded-rectangle ("squircle") corners, blindly running a blur-threshold or morphological pass softens corners a *second* time, making 14 px glyphs look blurry or mushy.
2. **Typographic consistency with Antonio:**
   * **Antonio** is a tall condensed grotesque with **sharp, square-cut terminals and 90° corners**.
   * Making the Chinese font *rounder* while Antonio remains razor-sharp actually **increases** stylistic mismatch between Latin and Chinese labels on the same pill (the Chinese reads as softer/YuanTi-like against Antonio’s crisp, machined LCARS voice).
   * Notice what Apple actually does in the Dynamic Island: Apple applies concentricity to **containers, badges, and layout margins**, **not** to the corners of SF Pro letterforms inside the pill.
3. **Honest Recommendation:**
   * **Do not heavily round WD-XL Lubrifont’s glyphs.** Its native subtle squircle corners already sit nicely inside LCARS pills without sacrificing 14 px legibility.
   * If you want tighter visual unity between the text and the pills:
     1. **Either** apply a *very subtle* outer-corner-only pass (`r_convex ≈ 20–25` u, `r_concave = 0` u) **to both WD-XL Lubrifont and Antonio** (so Latin and Chinese share the exact same micro-fillet on outer stroke terminals),
     2. **Or** leave both fonts’ native corners alone and achieve Dynamic Island-style concentricity through **optical centroid padding, inset pill badges, and rounded dividers** inside your LCARS panels—which is both more faithful to Apple’s actual HIG and far safer for 14 px Chinese legibility.

---
**🔍 已为您搜索：** "Think of blurring" OR "concentric" "Dynamic Island" "Live Activities" developer.apple.com OR transcript OR wwdc2023, "developer.apple.com/design/resources" "Live Activities" OR "Dynamic Island", "Coordinate the corner radius of your content with the corner radius" "Live Activities", WWDC 2023 "Live Activities" "Dynamic Island" design session concentricity OR corner, "Desperately seeking squircles" OR "Figma" "corner smoothing" "60%" Apple continuous, "gooey effect" gaussian blur threshold metaball SVG feColorMatrix, "Live Activities" "Specifications" "Dynamic Island" "corner radius" OR "points" developer.apple.com, "Live Activities" "padding" "20" OR "11" "corner radius" "ContainerRelativeShape" developer.apple.com, "skia-pathops" python API "simplify" OR "op" OR "stroke" OR "Path" fonttools, "Brad Ellis" "iPhone X" "continuous" OR "squircle" OR "curvature", "pyclipper" "PyclipperOffset" "JT_ROUND" python example, "shapely" "buffer" "join_style" "quad_segs" python, "Dynamic Island" metaball OR "gooey" animation Apple OR third-party OR SwiftUI, "CALayerCornerCurve" "continuous" apple documentation squircle, "fontTools.subset" OR "fontTools.pens" "FreeTypePen" OR "BitmapGlyph" OR "Cu2QuPen", "fontTools" "Glyph" "glyf" "recalcBounds" OR "TTGlyphPen" "glyph()", "Cu2QuPen" "TTGlyphPen" fontTools example, "fontTools.pens" "skia" OR "pathops" OR "removeOverlaps", "path.getPen" "pathops" OR "skia-pathops", "Live Activities" "Dynamic Island" site:developer.apple.com, "Dynamic Island" "37" OR "36.7" "126" "Apple Design Resources" OR Figma Live Activities, "skia-pathops" "PathOps" "stroke" OR "PathOp" python example, "Dynamic Island" "Human Interface Guidelines" concentric OR "corner radius", "Dynamic Island" "blur" "WWDC23" OR "10194" OR "Design dynamic Live Activities", "ContainerRelativeShape" "concentric" OR "outer radius" Apple documentation OR WWDC, "WD-XL Lubrifont" OR "WDXL" font UPM OR "unitsPerEm" OR condensed, "potracer" OR "pypotrace" python "Bitmap" "trace", "Design dynamic Live Activities" "WWDC23" OR "10194" concentric OR corner OR "Dynamic Island"

**🌐 来源引文：**
[1] [youtube.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHDU2BCJn2VwNVjEtR60naCSUTIqiAoVmNf8rq5udjV9gqcQd2UpZN4kiovMH6njw9PpiacC93hpORkIoaDnRCGEdZXcZ2VFdT2NtzzRAiKngYZq5D0hZqI-8SCyiDW0Lvd)
[2] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEIjKV20liTF_mXN9u4IsQzcHHbHWu8eZCcwQJXgPbks19MZBDh3XF4p30NG9bKDhj9cw7AuAyn9f9jrW9lXjFmdQD7B9NB96sJIhh48sKGKSEu3bnaCupoaFR8Ca4urPzi0xYkZbijcmAS3zmgIAx2R6hpGbR2HyEf8SnzaVkO2Lc6g49LuYbHoBLs0Sg7d54yADQZGQ==)
[3] [medium.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHV3tss1MVnGve_yiDNJdmRKy5G_6cNhyGBR-oo58N2_uMONTLvBwHt3VoMSMZ7PRSxJo5ATv0NJQmydtWQLOEDWQUDhbWiiuhUOXmwecL109FLAoaSy9EG39oIOQQ5s-9FGZ-jDwU0QWXyCo-jk1h2TFKa9txaGT8mIm4x3uQv8t-4QdJGffcYaZnrBEzLv1uCk_DNNL_ymtJ9w5HRMkPNlD04dieS__k=)
[4] [medium.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHV3tss1MVnGve_yiDNJdmRKy5G_6cNhyGBR-oo58N2_uMONTLvBwHt3VoMSMZ7PRSxJo5ATv0NJQmydtWQLOEDWQUDhbWiiuhUOXmwecL109FLAoaSy9EG39oIOQQ5s-9FGZ-jDwU0QWXyCo-jk1h2TFKa9txaGT8mIm4x3uQv8t-4QdJGffcYaZnrBEzLv1uCk_DNNL_ymtJ9w5HRMkPNlD04dieS__k=)
[5] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGnKJ5BEyY7DyeBqXtWF0l20mY5p48VgW6FxlsyKYFoEhrcS_GocKC7VB9vhq4bpDLCpMdm1L91bH1rxKoH-LxQm_hOsPWSa4AxX6oFCQWMkhf0aYkvNBAxK0boO9IoBz0T3HvSgd8Vvi0_d2HtwMVvF3qgWGjZlx2U9Dw=)
[6] [medium.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEbweGRCPs1n-r5Zj4Qk_IeFmnkYGXPWki3tGgj5cmGJjXyd8hvbds6Eh5GtLxMRnABAF0wQpAU8onG3djC4huXx9vZUi8hO2cBVnphQv_WH-Z6jGsxJSgVnuRuW0PWIs6si743A5BU5124Z8SIoR1u8aiHFzchN1xaElcEn8o2inGbRDYoBUedEFDcp-0lg2vvHCqRXCrwvWC7uOc7KhzuGstPtSGrZaw=)
[7] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHyGH-p5hF-6fJH8ElX_tevJerbqZzMnqbpmVTkI4qWulUZpvYMp4nlgm8CGzStZlCs5kdheN5Ssu69bOgzJMKXy6Kei5CsyTaT75YClj2VlqpWm8lN6bETnizm0YDFhS55Xi4=)
[8] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEJfyv2_iqyiipPmh1GNFQQK8x3G_e8n3DCwDCc7o-MIGNCW27S_fzhj_CDUILmw-Da79Q0YXYvkmLQGQywxYyqHLeLhMkC2HqZ7TtKjQ9rdzzfq8ZbSZV8Rx_N1wm3xplrnnpVchd-t3i4vlaIED3NmMcl2-y0Tz2S3L7Y673AZHo_-Tfi2Lcv0PiC3H8Ba-QxOQ==)
[9] [figmachina.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQG9WAaq8gdK5kI0925BvfauenXe_fYA27-6I_KAg4sWeNOhM7QDWXPPE3LWnKMVwOsEv29RFqYCZb6EzBBcYAE-fznD4yVsDm3xlQBIblQGn-1zhfF7z7gXAk2dlhTpuchIc-A=)
[10] [infinum.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHVHsZjNa4B8fGGeDSoZQp-sU2kGtD9WummaxHLWNwXf8y_WmErg0nM-w_DdQ9RQyGPxa4fSo-QaBkSIW9Iw63ytmzLTJ5WtlkznjX-l9Kvk7R0fv89Hy8P4_jN_4AytdqMjaf702k_3Egf8HTmjhxvtRuy849O2oBGYLxh2hNnrlyimjeV9Q==)
[11] [notificare.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGp1ABba3hvlFO-8Is89zIbvrayPQjNUz-nfuhE-Mz4tuKdnSygX-cTHcEQ2Ou0yAov7YZHCIx3mIPU7N28b5RLFOHMuzQMNZE_v3YNb3GXFHESniqnOwOR4lv4BlTqk_zbL9B5fTtZE5iNBZ81X7X9ojPrmEvL)
[12] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHKLeYf-0aPzP_HuXcRHsFxgQPRqCZJ5eabHlt1T2yEnuy7JCP2s3rjrnLn4nL5AMmVwaRVlqW7kyW_pohXpSCarSt6HoW9svJwwbx41UvIUoFnyKCrgG2GssMRjb-IoYjVlkYlumTleqo2KXl0XoJ0nOrqhDMx8ICJ_twKdjVc1Csmq2Qz5zPzUEM4r3DF6iTsauf8eLr-KTNwAFeMUxI_QGig6pxJGGCkrBBVKFne9Q==)
[13] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHpSzsUAH_cqM_B0Ggh6UuBETwNwrdK-Hu7wiHoEYTB842Tj9KhAxs_0OtQUCJidwAaUVWY84CchZBecNkV3vKQWNOHx4S-WkQNr6LKdDNF7gBn3cF8C1DGFrKV_Am7dgXhNsFfghknjJ2DqsEiVZbD3MTmlUzs4HEJ3ZMMzzI=)
[14] [createwithswift.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEq9sse7toZqabseOVMi6zSUi-zUrYJtelnYBFYOX32Dhak-skTsp9RXCK85m9AhunfG4GJJfKrdYKc3VModbZaxBOs23e6XHANcRc3L9WnmFS4pbQsSa3Q54VM1LbiGpwNz84hVUmStblgCsNv2SixSrwbERD3LszY)
[15] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHSwImLf-_CWHnibAOfSddtPrNxWR-OKDoxmzfTTqRMGJTkyb-7ZFDHz-gnQN6SI0oDdKry72Wt1UXlgju4yktGbP7wjmEORnXeRQidabEoVI4N2WJemXIBRDblvIpHyT-0_QcNDEsc8TXZss4FNKhIkXF5HBzsAYxxRNmr7o1U)
[16] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQG0AaFiKeduPbNT1hgw-KdJlFx6LXMhcNaufFsSrYERO-kl37RlT4NiwVmGywQge33_34St6rbACazEyUYje6aBuU9PWarO-izVJJrGD7oG3jQDZD2Z0KkahvrTb0WTO7iISX1V89zzVVsLSVhsbzvMaKG7exlZwwQMLHg=)
[17] [stackoverflow.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFfo-JEaRixWBtKSHdH7fE4znRC251zPOp4xBFlc-Zwv-r2aEDaUqzbfJjqT05GgnYKRzuPSuaIJTpXZrPvBMFQa4I-NikBixKG3w5SHnULT_vjNXP1IT0Ab_49UtuAS04rCYcgqX9S4vICNPLxUD-dm79shsAew6VsllcKGghEaEJcJxVUVuGtG7zTlLx3sEZ4ddseDGOO98dvXiCGv2BZzyJkOdhJvzuPsGAcO3X4KGXD)
[18] [sagarunagar.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGTQGmDBaQvnSyDJpj0LB_D4v_HdB5XH6g5EKlPbFqkTy_qMEg4zvPxph0kHty5wFUCe0KpQNo9-KsIsQRT4ilRFW77UED4G4aooEs9SHDsksocN6xn8K0v_w3HFCtLc7AIe02bokrLJGsPfJqOqSkPPmRXhEg3B120SSer)
[19] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFBT-o0d9QZnxfF38XlpmiNKvZCriQEJPoigsFmDi6t8r2hl5uqTqg2Ue8YXDLYpARBPnE9suKrxcglIa6UhdfdSxa_aiNjYKEK2mtHsyplwQGsTb1XckJiV280QddxQmxrx6xWhERPK932TcRqV2W9RqfpFJU=)
[20] [michaelrowe01.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHuSu-iV0O-XP1-mRnwBQdsPRYECnvLDOkOrtj2D_AsDidGPoyB611EW-anBbWWUxLkMa_ILlc9u9tW4fPOw8FVC8Of88nnUWF2MC-SLNQOMry07pwGF7wXJnj8HQkDGxq2_5-hIwQQur2UjtR1g4FhDhxiGrtcCqFdBBW20ig=)
[21] [codefather.cn](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFq_d01pnYQPdneMU_Lo3w6G4rS1BE_g1krnPruJ8FVDaEnwkpt9sYNWpzeRUnWIe0TTMApx4DCgYqAkQ6Xu4YhnmVj1WG41aH7a93wuLSlnyVqroiI-6FDj0KqTBoJiHyLLBlya2BLCds=)
[22] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHQse6FnNzq8lgVAbtUa6Y-5RnXdI1fq_CJjMJ370xmHJpWjQDTGzt6-Pa_d7qpPE_j1LqoKmg4nS0OIeTGETUtkYNcJJnD__JaWfR1uzBwG0jnennKBFsP8JvDzEzmMjDf3cYHO4ypOMRHyUqxvZX5CWj1JxRKsUtbcbL8daqa-rLIQMbyI3ObU4fn_x7jR6_fm-hHrWHi8jHuXILq8wqQFOX0SidpjTLNsaaSwa0r)
[23] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFOkxJF2imBosID38PGxg82m63BKfE8vlk4_3U_dS3MsO9E4k_6qjW-ioGmgCVL5_n69fBXiUZDQkm_VY7UVaPAJUTb9188SR5jimUTf2U7FmknRIwVoOiIPpOqTEj4mQrGqJo=)
[24] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGFIgBmCYva5gb5_uixXips6bG9XIR5bCJkU3mVd5AMJn6V572scKuMUpDMCeqnY6PFR20fqugu3nQHs-NxAraTIlSiQ3RCPJzZXdtoa46RhZT3kmuZQhRVe_4dvzHeQ38OO0BN_rTh-46MScz1pROVQpKB1Ey4ie0MOknzgwqJ)
[25] [useyourloaf.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHWpAVFqkVwPT5-h7Unw9pvtrnxIKRHdX4PJKxT0uoAyhdAYfSeiJ-ZC_uK_kjgQRlU7xMkypPQgJI9xjXmSqAglZRO5t9SQFwQ7pWVuDPeIZmFcg9be_gFbOjb_cpVnTa1E4_r8d2NTY7OBw==)
[26] [youtube.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHzQPoRYt4ck_Y9aCa_x9MlMQmZM5FlTvlZ2fka2GUmozdi3_U_Ca3_Cy0F-O1iXVQgUCvUCVr8dk371mIJXvXIwUDOmOkb6YXGyYLDCKez4Pnsz-oNBBY_J1zfmEl5B-70)
[27] [youtube.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH5WBKoBRfqlPKplf4wliKYozNS9w8aMxwO--Iaf0lxxlK4pmmrL9rg4rnUWZKix4KoRYX1mBcV5s9HxRkZjXzEA1SREgoyE0r7dMMiBqV7F5C205t25Rm4gLbUkBoeMV2f)
[28] [youtube.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEZIZujwb-6uRE7lHls5NOm_VEIkQ6jeHdGIx_fzKDmDgS9RftKh1TCxbAA8j3S-OXvx3qSMQN4qm_8IH8EufmtUwu59m1U51i4lvJaLex7XuCnRVHDJ2o5qeXil_tBG0Wu)
[29] [reddit.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGsgjfmoX_LNlR_g5ugtKvMvj06EmLeyI93J9-ht8KijLZmPP1Aa0DJQG126f40BFQYeZYW4i-5ojSJ39ImoDlX_4lcPfn0dJ7T-2tjKajPAunx2XJRhtdp5_WuwjNv7799t8aMx1F6l9AD3izNsiybfYNrS7o7yQHDhaAa_9ZWPAEIB6wS7-4Pcc05jTQndLx1sJdRDcBdGGmRCIujiA==)
[30] [medium.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEFZx6Z_9whV7fMmGKFO3eAs4wx5RjtoOkG3YnIXO2eQWfPkLK-v8xLX-AIETzAwEqNhP9Ukozvmy24EiZ3JFNNyVWJF43bFdJH8dPGq5y0TvxApBO_hIikyQ==)
[31] [stackoverflow.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFxkR447KZYbfjhgOwgE7UluTyQj43TrLM0qCuCbhm7p4a1j_8x0WSm2Ph_7L07UTegXPmXtivi0LGqPyZEq9VY0yFW8VeKkJNcZ2t0aybgODiBAvgzHjXiKjnMNjxhFtM46lxseebFKaobPt2CgOmaqE_ghQuVMW0EbZ8F8GUkTVVljnAhXJI20Arozo0=)
[32] [roobli.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFPCvC5teKRKZvfYc8e4nf8Kj-wri-5urMQt41QZTz-7-UAReVTXRJ0HUydJSZcmxxkHfXkyF1PfSepe37XswKO-VIecfozOAAs84i6RVHOGfyi1TpmqSpAAGoS75bPHM5zQwGkfMLxOg==)
[33] [stackexchange.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHF8mEpZahJSYVxtGhfgHPogyfdjO0HMXuGsXUoCr0kvYqQgqo9k2KrWI3M4HDyby7LvagqeS4ip8KefSUV19h0JL6RjhL2oe1JMBAkA7rqYS88g-mYCtn--r0rQCIAkqsY-mPCvhVSQAnw9bkRHCyTJqb83RjTXUWycyC4B0fH_ENO8YXsvc9D5ORo-UzA3C49-vqD)
[34] [kylebashour.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF66eQt4TQl9Sflioh_xp44DGcSKIN9_qAJczsozvLdzU6swvleN6OTgQl55nIM0mQGTqQU6SYxZG_LUIdGcRma1JGDHFUMBqIfGQwQFtfXaNUCl7T1MOzvW9PVA2yUSOmM5om4FwYoUdRHgVGm7l9fYvMMEsgUeMmDcyiw-LSFyQ==)
[35] [js.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFXHYw-zJvnNoP2nCgkxkDUhzRRGRtiQ42gDbYEiUvlIyRjjVkVZJFxudFArluYHRYs0q4Q84IVrYXgmLRGn7D5PG09wSpyiLzZldR0zQYXwv2RfZoDhGSriWA2Q6zj-Q9rBMIxSXz8Bfvafv26qh_R--rsmw==)
[36] [medium.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHPBf6CnLtzzBAY776iWW07I9ZDlF6lJMCIh-8GcBg6qz22U0NeJA5ajp-BU5vzLOem1E8TFdmGT0eNaChN_1HljH-HMZY0qAhRq16IVKWydJXGnMs80hCLhDB_LJc_2Yz18QtGf7kgDAr4HWO5x_THL5LVcagqFnOO1SvkDD9w7c_cLX2jE1vO3peIkfc2VkAKpBD8pgRUyxI5HuN6r6I1ft5U)
[37] [medium.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGJIXxuQAFoGPAhUxl-IejteYBEJ_0_f4PXufgflKehStYf5TBBX93RsjULQN_Fo5sd17Ep3tRkq7yyARfqBjvvDImHZ9v_6OriBPfqYWe53ZE7uJWMgCcLh0S794gpxSUZV1QEIcCPWOHqyhl5e6vxJ2EGrbY0pLR5BDdOBxr_6nk=)
[38] [iphoneincanada.ca](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHGgE2ubJ7f5yybZD5M5uq1keSC4t6lQwNBDgAWro2QiE9F2LgjiwnjVUTzd8UOiHKe8kk7jFKjf3yTYs-jnuoUt6jwbTP_HJpZjZpm7UcVCaxOZ4LlupYnoyxRtZlf8JD10w2uuBQjjQ-3eiupoJx8jB4Q1bha1oHN_RmZ8Q6xQYOsOEsdPkJJgmqgzX6XarufkQ==)
[39] [figma.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHD8NCN_lkwb30foNC-raLRHIwSUv6yaV0Zh3RMNNeRBh78bMw1A6_zPCb1mAp-XjGEWsG5VqBcoDNjOcA02fyY2T2j_XkVursCaociMWYR0R730fQeCAK01BAATfl2MQPwBQoVvoGlujPILVQZiZN-o66VAKE3GJwu0yPQGsuXf0Z6cT4UJWWWgToHCOTf)
[40] [electronjs.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFC3hfOdKpAlStfi6-E8YbwujLpQZkCQNBzZ4UO4hDCicXHi9gqM2_zHMq5ywfImQBPnnwPsdOvmYK_Na7PFlwJJJLzEwdzy-NOAlx7eXsrsLBGZ97AGTo1uiaHHvcKOQ==)
[41] [lobehub.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEsV-kIuJ2WuQCt536N1sbzZ38N-RRo1KYLO2s5MVqIJkXe_Y1gVE6TrW9AFKgCKZainGcb1aI9J5SxEuYso4mFeADR_vYHgp1diKSPuXuEO-noFMZuSOtDLduFFrfw7GI2Aym1zBrdHkP_-BGwbmoOg34=)
[42] [js.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGDW3C8bX3PJEPtENfT3zQfjj267y86ezqIczGWXEXoXlKoA-b6OtNbw12WkOqF6YmnyGXRzFxNc2JQL_2fNgjzo5Jt08YsEIOa_p1QPlErWy37sVs4z15XlFVILaS1Ld0Fks_Z2vQUcetzrog=)
[43] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF2gbLfqTCnzdMF7wxu8nGZW3maMNHPTdhkmUMVr8x8FUbMFN5w4wBxvuFp3XOL95X-sl_7jCFtwjJj2qtl0_pw2wbpV5qlBnxzflM656O_GF88tqzlLB4sTdEwQLA1FpuQ7eLLzmc56YWaurxWDqBDKDQ1NOAybZFJELOnTEc=)
[44] [animationpatterns.art](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH_u-QZfjvtVmdgqnx9rUm8sdpJBqBNyucnFkY2O4-NSOHR6orRpZv8890fy8U3RUC8DzvbPz-jbKFqmAGtcVgJ93VkisGOC1NiVmhAnbOFp3b8iMsE3Sfrxo7zI_SRlpiaCfQDkBuIdhIl5Dj49MkjRUXle5xvkA==)
[45] [css-tricks.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF3-cC94BfwDSOi2PfiU4gBABwLd_kbgTJS-KL8YVQt-_U_7Kg81OmeYpKH0BP-L4FcoXCK3Y6_FlzrVHinuFSUr0HkTM2_O4KyDZPXGKfC6nNqE1STWNGYg4E=)
[46] [stackoverflow.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHylQ7EAk6ZiE5QGub64g7ALmcRZvX66_5zwHT0G3-51h_NVGfrZpeKR6bzKoeTT6uMCj-1f962d3ncWLW974niOQMzFNe5rpKbN7pBWXAODrVVL9oDaIjaF4nZFGUiWVBb977o81BL_i7Rxd2gbsR0Lr3c6ZARCP66K50-HAN2UzUw1w1gP8_eusxC4DBTgdiue8GB-DPHysI=)
[47] [animationpatterns.art](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH_u-QZfjvtVmdgqnx9rUm8sdpJBqBNyucnFkY2O4-NSOHR6orRpZv8890fy8U3RUC8DzvbPz-jbKFqmAGtcVgJ93VkisGOC1NiVmhAnbOFp3b8iMsE3Sfrxo7zI_SRlpiaCfQDkBuIdhIl5Dj49MkjRUXle5xvkA==)
[48] [animationpatterns.art](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH_u-QZfjvtVmdgqnx9rUm8sdpJBqBNyucnFkY2O4-NSOHR6orRpZv8890fy8U3RUC8DzvbPz-jbKFqmAGtcVgJ93VkisGOC1NiVmhAnbOFp3b8iMsE3Sfrxo7zI_SRlpiaCfQDkBuIdhIl5Dj49MkjRUXle5xvkA==)
[49] [pypi.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF1k97D1-hrZRKZndF6QyRmKnq-5GunLrKgE3iM943ksk-SDhDZnfim_yPvjKbDpnfjRkwMrFnvvoXn9KcmDlYnum079BTpeQqtzE_5pAv68eHtL0nSB0a_qjPXyQ==)
[50] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGYvKimwI-SXHZjgI8rFHmJwOrhMNrfgFSnRXPv67ACvI7g4B2U06hhTfICpu6AA3C1E3gZN8Oq0pp1X-40WaqFIxPbymMzgsfbVLr3snD1OAMDk8JWKn1yFNMdVoLzdmfxU0QdWqW3qCA5g6s176m56gAXi-B3PlF25BL-3tHJM4gfY6kCleT17ypn1g==)
[51] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHuXq4YB6ueDiVJNTGFvl_0Shj5DXNU8oVH6i3f4uHNjWliUTkkAnpNSEevaUsS_WqwK-2gOPwXF8v8VrzmsuhnXaKcjAa-0ujD5l3ykOcnbJBJ6YfgMAagfoCbIA==)
[52] [readthedocs.io](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFMBWiD7EhADw9JO92k0jTtmV6ebE96I6vo79p7Tr49_FEewD6JTxc3S7qf9O4RmARV8RqCS9TN0sEiCgoSLXKuM4hoTog8sYVscHVpzkdb6akhid2UkXUWb-SVRQEl85wgwyqQ_poguLrUIq8JiobXc9BNALQWNmhovhUU)
[53] [pythonhosted.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF5LySTLnO8EAR5B2g3BnA9GQRuHi_fJIMgkjzdmKrXO9dkb8xMeSfMPuvtDL8YS6ahtPjSDQnxO2qmZ3wR-tderpuQtzkpa8G5sRFK4qE2Tqm-LpPI1CyYCXzjg-v-2Tm1)
[54] [typedrawers.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGy9Fz1KKTdK6OUCnyg4gIQANDpHT5AtGlBHIsfM1mi50I0tzdTSilUR9kVuWgrGlmBqhQCqHIp7MlvkeR_NBEPgR7HPyQxXekLeYz2jpLKOVPhf0EoPmf2kSsYV_kHulmMnNQBjaPF5JowPDeDLuTqD2w44HD3b3DmOwM-iZv5vX4zv0D9ocjrXHXs)
[55] [github.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHKG4m3DV46rmIFeeAcCorHL8o219kCDM1rCZSWzrjea_RzxoOrylhS123RdJ-qlbfJkt0W6HVLXiSD0w6QMl1R4o3Md0jp81Zfs_rraDikYI2Yd-YY503PXI824m3TnxoOzF999i3XjUlHhWigA9rHzlSK-aiUQb2OOilDqaMF7eFXmOoSNtQ=)
[56] [readthedocs.io](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHaGgKQWE-CMlOHUftmeuJkLXVe_2Hj43Q3c3zS-qU9nx7H_Hc8jVbU1kXwt2r-oVIeB9BjTTHAU4-u0vxwRKIuo2YBm5TqOVgkLDbIpzXZ1N71gNp8isnWNet48ChMJRCYk9Jx8UkRgpbbSofMu9yCqT_1Mym8SznIXZ3YUeFxX186WEr10hBw)
[57] [fontpair.co](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGzT22idSXTvHVJJVHbAnSWWYowkz_SxxL8qqtl7VZOk-ciiczckfNJ7nUrUMuFSFz-XVzYbC_Jo37fuNK1T7GsxY0ccZIf7oTEwa0RjQi9ZB1GNlZfQdC0RSAXcQofSSjC7IuDkWziFg==)
[58] [readthedocs.io](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHfH2Cc6xSPNuFT4Ptk-OKXqdE-EARYIyXOqu8WIyQDmPLUIh1Ao7BYN6VgOBUBlpSjuBNkYPWKmqXKGBS1uBq0uvHNtM9WDVtugdpQcXUr28-CpRil5-c1d8-whD9BekynvWlw6T0bKKX25KW-vBfa9SBtr3o6)
[59] [readthedocs.io](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEF2-V7pvZI6qMlOQ5-PSY9ZwmJQqw9ksPvtQ1nKbxbtyfNjy6iMgDX0EoxjQJRTCnfyvXGuZx-TsuFrTGOI4o16r0e6eybsMm4eXE3u3RTpPWLbqHw032Z-CSD1maYdasa9vXBi8dkkCX_sBaGZd0wX0opRvs0eO8o0LhKullLiC3jv_o2HZdmzQ==)
[60] [noo-studio.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGMMOp3X2AyrmoZP5Iwj3WWnzTV4vcs9ethavKkGWgLcizUZ20OSf52gkqHr4UCI30vYkfwQis9vTKXFc89b2gfPagLmKVbHZLNcB-A7jwmU4XqRlpqTqUHYIvsF1Y-V0VH67ITrnLpBvU13t73MVrE1Ck5VXFTP1R_)
[61] [readthedocs.io](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFTJ_T4ZWCjwCwW9hGpIloEoBCl0_h9du5uoDagFn_pZ1l6so0AgVDt8JLXH8zqu4kUF4jfx7IMwmPQUJQx7DLlZgqLnCrjh4IMSkCIKkNYGjI8pIs1WEVy4oM6yKa14mbxkpGpOoJ6nCX8_kyLht9TZxPjMUiW_g==)
[62] [maxkohler.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQENd_gQrY63A1HcjiN-3oDOaZ71x-uBS-zfkOHgA6xwa0pdZAunprD-VsqXo0-i2aTGQosWw1WazO8A2Rh9tvuTUP5SY_mi9WDy9UgnJlPTBwTbmFZkpXnF3aJ390AosCD_pNoGMije76zfZA==)
[63] [pypi.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGnvbV0x1iYAc4KyPLt6h-zETlQbZWP30xv-Y4WlrM7irE_-OEGQ31-b4cxbHtcbrlBayzbLw0YFrdvoPa23ksH73mQxcImzXPEIvp4BLU9j20wmSCZC4lDFA==)
[64] [apple.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGnKJ5BEyY7DyeBqXtWF0l20mY5p48VgW6FxlsyKYFoEhrcS_GocKC7VB9vhq4bpDLCpMdm1L91bH1rxKoH-LxQm_hOsPWSa4AxX6oFCQWMkhf0aYkvNBAxK0boO9IoBz0T3HvSgd8Vvi0_d2HtwMVvF3qgWGjZlx2U9Dw=)