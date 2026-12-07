# Console dialect

For a person watching a complex system for a long time. Slate frame, cyan data, orange only for state. The diagram is the hero. This is the "Picard-era" console, not orange TNG blocks. Starter: `assets/console.html` (shell) with `assets/console-modules/` (home MSD, propulsion, fleet directory, stellar cartography, star map, autopilot events and side pages). The architecture, motion and autopilot rules are in [framework.md](framework.md); this file covers the console's look.

Measurements below use a 1920x1080 stage.

## Skeleton

- Margins: 24 top, 25 sides and bottom.
- Top bar 34 thick, bottom bar 25 thick (asymmetry is deliberate). Bars are cut by 12-unit black gaps; the last segments are dark `g1`, with an inset black slot holding lights.
- Two elbows sit side by side, 14 apart: a thin one (stem 86) and a wide one (stem 182). The wide stem carries the product name in light weight.
- Elbow outer radius 60, inner 30. Not concentric, always 2:1.
- Punch a 12x12 black square notch near each stem end.
- Rows: 31 tall on a 38.4 pitch, starting at y=168. Columns: 25-110, 131-217, 231-413, and on the right 1810-1896.
- Empty row slots are a feature. Gaps in the stacks carry rhythm, and the diagram's large parts claim their rows.
- Title: top right, right-aligned, about 34 units, weight 300, in `o4`. Secondary name: bottom right, 36 units, weight 300, `g4`.

## Colour

Three ramps. Elbows carry a very subtle vertical gradient between `g2`/`g3` and `g3`/`g4`; everything else in the chrome is flat.

- Gray: `#1E2229 #2F3749 #52596E #6D748C #9EA5BA #DFE1E8`
- Cyan: `#002241 #1C3C55 #2A7193 #37A6D1 #67CAF0 #93E1FF`
- Orange: `#EF1D10 #E7442A #FF6753 #FF977B #FCC59D #FAE3C7`

Rough usage: gray is about 70% of coloured elements, cyan 25%, orange under 5%, reserved for titles and real state. Text is dark on light blocks, light in the same hue on dark blocks. Never use pure white.

A module may change the mood wholesale: a heat-related module replaces the header with a terracotta bar and takes a warm accent set, then returns to slate.

## Components

- **Block**: flat rect, 18-19 unit label, weight 600, right-aligned with a 9 inset. Commands get a 5x5 black dot at top left.
- **Vertical gauge**: bracket, 00-100 scale with 4 minor ticks, rail with fill, ellipse thumb, slivers of status colour, numbers top and bottom, small coloured squares at the ends.
- **Horizontal gauge**: name tab, three ruled sections, sliding ellipse.
- **Track bar**: name tab, segmented caps with tiny notches, floating two-tone range.
- **Light row**: dots radius 4, pitch 13 with irregular cluster gaps, on black slots or at the end of leaders.
- **Leader bracket**: dim `c1` 3-unit square-cornered line leaving a block and running to the diagram; goes to `o2` when that item is in a fault state.
- **Pills**: 85x27 in the elbow pockets. Red Alert is always there.
- **Diagram**: the hero. For a vessel, use the blueprint recipe in [line-art.md](line-art.md); the starter draws `LCARS.ships.plan`. For other subjects, apply the same recipe to the user's real system, keeping it large and characterful rather than turning it into a generic chart. Give it **one** concentrated orange fault region for the eye to land on, never scattered red.
- **Module rooms**: a module should be a different composition, not a re-labelled grid. The starter's rooms: `propulsion` (warm header frame, warp core on the right, nacelles top left, two captioned bays below), `fleet` (wide viewer with a wipe, filter strip, spec panel, vessel cards), `cartography` (pan and zoom chart with course table and side readouts) and `map` (the 3D galaxy and region chart, see Charts and 3D).

## Motion

- Block repaint clock: every 900ms flip 3 random blocks (12% hot). Hot means real only in real rows.
- Fault wedges: re-pick every 3790ms. Gauge thumbs: 4.7s and 5.9s. Sector opacity flip: 700ms.
- Light rows: stepped states on the shared `LCARS.amb` clock, 1.2-3 s per dot by default, 13-42 s where `core.ambient.lights` slows them.
- Cell banks: a travelling 3-cell hot run at 230ms a step.
- Transitions: colour is instant, .6s for opacity and transform, .9s `cubic-bezier(.5,0,.3,1)` for page pans. Hover `brightness(1.35) saturate(.9)`, press `brightness(.8) saturate(.8)` with no transition.
- Module change: the old content cuts in one frame, the incoming tab blinks until its intro ends, the active button goes hollow with a coloured stroke, and the content arrives on an uneven `sc.chain` (beats of 60-400 ms). The entering module is told the live alert state.

Glow is off in the frame. A soft bloom is acceptable as an opt-in setting, and blur is fine inside imagery such as warp fields or reactor cores.

## Red alert

The layout makes room. Lower stubs shorten by 115 and the lower bars rise. Instruments shrink to .75 and park either side at the very bottom. Two rows of 40 thin pillars (80 in all, `#FF1A00` around an `#FF9A2A` core, tapering from 3.9x44 by the emblem to 2.3x32 at the ends, kept thin so they never outweigh the content) pulse outward from the centre on a 2 s loop, each 25 ms after its inner neighbour. The central emblem is the canonical LCARS alert graphic, so draw it the canonical way. Two red wings sit above and below a black label band. Each wing is a straight chevron on the side facing the label and a convex arc on the far side, meeting in pointed side tips. A black channel runs through both wings, and a stack of nine rungs (red, with an orange core line, fading away from the label) continues inside it. Short end tabs close the band, which carries ALERT in a heavy extended face with CONDITION: RED in a thin line under it. Condensed console type looks wrong here; draw the extended letters as stroke glyphs if no extended font is available. Black out the frame behind the emblem so the bars and wings stand on black. Measured proportions at 1920 wide, from the emblem centre: wings span 27 to 77 px with tips at ±87, the channel is ±42, tabs run ±74 to ±105, and the lettering is 125 wide and 20 tall. The bars are about 7 px wide at their peak and mostly red; if they read orange or fat, they are too wide. Diagrams gain a red outer outline; cool data stays cool so the red reads as an addition. Colours here are purer than the rest of the palette on purpose.

## Charts and 3D

A chart that must show both a galaxy and a working region is one world, not two pictures. Put the region chart inside the galaxy model at its true place and move a camera between views. Never cross-fade between a galaxy image and a flat map.

**Composition of the galaxy view, back to front:**
- **Disc:** a soft, photographic disc with a warm core, blue-grey arms, dust lanes and pink knots. Bake it once into a texture and draw it as three stacked layers so it keeps a little thickness edge-on. Add a sparse sparkle of points for depth up close. Mix in blurred mip levels and tone-map, so the disc looks photographic and the core rolls off instead of clipping.
- **Polar chart:** thin pale rings and a spoke every 30 degrees.
- **Cream lines:** a thick cream rim ring, a double ring around the core, and the quadrant cross as two cream beams that break at the core ring and fade out past the rim in tapered ends. These are the strongest lines in the picture.
- **Territory cages:** the signature element. Explored space is polar cells (between two radii and two bearings) raised into wireframe blocks, above and below the plane, each to its own height, so the result reads as a bar chart in polar coordinates. Use one colour per power: Federation fan on the Sol side, Borg in Delta, Dominion in Gamma.
- **Distance-sized text:** rim ticks every 10 degrees, numbers every 20, and the quadrant names outside the rim are all sized by distance like objects in the scene, so the nearest grows huge.
- **Labels in the plane:** arm names, peoples, survey codes (a few in red), and GALACTIC CORE with a dark outline so it reads against the core.
- **Overlays:**
  - an arc for a wormhole, rising out of the plane;
  - a red locator leader from Sol to YOU ARE HERE;
  - one facts line that changes every few seconds.

**Motion:**
- **Idle:** a loop of three shots while the disc turns. The map is nearly face-on and far, the oblique view sits in between, and the flyover is almost edge-on and close, with the near rim sliding past the camera. Distance and tilt change together.
- **Out of the region:** the chart tilts into a field of stars, the camera rises out of the disc, and pulls back to face-on.
- **Into the region:** the disc tilts and recedes, the camera plunges in toward Sol and comes out top-down, the cells open column by column, and the names arrive last.

**Region chart:**
- **Cells:** a patchwork where every cell has its own tone. Borders are thin.
- **Meridian:** a pale band.
- **Names:** two tiers, the named systems plus a dim background population.
- **Stars:** a dense field of soft stars.

**Engineering:**
- **Overlay canvas:** draw everything readable on a 2D canvas projected through the same camera.
- **Text cost:** text that changes size every frame must come from cached sprites drawn with `drawImage`, because `fillText` at a new size every frame costs milliseconds.
- **Glow:** use wide faint strokes under a line, never canvas shadow blur.
- **Moves:** tween a pose from wherever it is, so an interrupted move never jumps.
- **Idle cost:** draw only while something moves.
