# Viewscreen dialect

For when a person is looking at something else: space, video, a map, a 3D scene. The interface is a set of small instruments sitting on the glass, and most of it disappears when not needed. Starter: `assets/viewscreen.html`.

## Skeleton

- The image is full-bleed with no frame around it. Never put a heavy LCARS frame around a viewscreen.
- Edges stay clear. Instruments are small and gather at corners; the centre belongs to the image.
- Floating panels: 300x140 proportion (resizable 180-600 wide, ratio locked), confined to a safe area of 20 inset and clear of the top 150 and the bottom 178.
- Control panel: bottom right, 600x150. Scanner strip: 12 tall at the very bottom, 90% wide.
- Top: thin ruler arcs only, drawn into the scene. Corner readouts: top left speed, top right mode card.

## Panel construction

Frame pieces are separate shapes with 2-4 unit black gaps, on a 300x140 viewBox:
- Background rounded rect, 25 radius left and 13 right, black at 40-80%.
- Top-left elbow: outer 25, inner 12, top bar 8 thick, left column 35 wide.
- Right edge: 7 wide, cut by 2-unit slits. Title strip: 15 tall at bottom, grows with the title.
- Sidebar buttons 35 wide, stacked about 27 high. Pills: 28 high, 14 radius, 7 apart.
- Labels are **knocked out** of the shape with an SVG mask, not drawn on top, so the image shows through the letters. The starter draws its labels in black on solid fills, which reads the same where nothing is behind the shape; switch to a mask wherever a labelled shape sits over imagery.

## Colour

The chrome is muted slate with sparse warmth. Saturation rises only with state. Offer whole-panel schemes, each with three frame tones and three graph tones:

| Scheme | Frame | Accent |
|---|---|---|
| Ember | `#b52 #e84 #fa6` | `#0a6a93 #1aadde` |
| Deep | `#1c435c #448099 #69c` | `#ad5114 #f60 #d68854` |
| Steel | `#353f45 #5f737c #8c99a6` | `#ad1f14 #f5493d` |
| Teal | `#265461 #5b95a5 #1ad4de` | |
| Gold | `#b18342 #ffcc91 #ea8808` | |
| Periwinkle | `#464870 #5b64a5 #5f6ac2` | |
| Alert | `#881100 #bb5544 #e22301` | |

Speed-driven colour: `#5e879c` (slow), `#0093aa`, `#ffcc33`, `#ff7733`, `#ff4422` (fast). Scanner period shortens with it: 5.3, 4.3, 3.4, 2.7, 2.2s.

## Type

Oswald 300-500, tight tracking (-.026rem), all uppercase. Panel titles 16. Axis 7 at .45 opacity. Clock large and thin, in `#6799b1` with smaller seconds.

## Instruments

- Graphs: bars, area, grid blocks (opacity from .23 to .55), fragments, paths, data cascades, image.
- Over images: random thin strokes and arcs (.5-9 wide, dashed, 15-70% opacity), with `stroke-dashoffset` drifting over 8s.
- Data cascade: 8-unit text, columns with bullet separators, each row a random alpha between .3 and 1, sliding or cropping on stepped timing.
- Scanner: 14 rounded rects on each side, shrinking outward, 120ms stagger, mirrored about centre.
- Rulers: dashed tick bands, labelled every 10, black on a pale band. A second warm ruler offset below the cool one, with a small centre pip.

## Glow and blur are allowed here, and only here among chrome

The image is luminous, so instruments may be too: `drop-shadow(0 0 8px frame)` on panels at high quality, scanner triple shadow (2/4/8), soft text-shadow on clock and speed, an inset vignette (`inset 0 0 80px 30px #000`) and additive blending in the scene. Frames stay flat; gradients are only soft fades in data areas.

## Behaviour

- **Idle:** after a few seconds the control panel drops to opacity .4 with 1.5px blur. Mouse or touch restores it.
- **Boot:** black curtains. Left and right part at 1.1s (.6s ease-out), top and bottom at 1.7s (1s ease-in-out). Title letter-spacing opens from 7 to 20 while fading.
- **Panels:** slide in from ±90 with a path morph over .5s. Close scales Y to 0 in .6s with slight overshoot.
- **Hover:** `saturate(1.3) brightness(1.5)`. Selection flickers rather than fades. State changes use blink keyframes with irregular stops.
- **Alert:** recolour all panels to the alert scheme, edge strips go red, and the view keeps moving; don't cover the image.

## Scene building

Stars need many sizes and colours with depth parallax, plus a few tiny galaxies. Build nebulae from additive soft puffs in strongly saturated complementary pairs (green with blue, orange with green). Use Canvas 2D or WebGL; for a user's video or map, just put it in the canvas layer.
