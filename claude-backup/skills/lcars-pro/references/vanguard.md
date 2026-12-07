# Vanguard dialect

A command console from another fleet or era. Same family, different hand: saturated electric blue, chamfers rather than sweeps, rings rather than bars. For something that must look bold, new and heroic. Starter: `assets/vanguard.html`.

Do not reuse console rules here: pastel, slate restraint and strict row stacks all read as wrong.

## Grammar

- **Frame:** a big saturated blue field, filled and not outlined, holding nested black panels. Think "black glass windows cut into a blue hull".
- **Corners:** rounded (radius about 24) meet long curved diagonal chamfers near 45 degrees. A frame commonly drops straight on one side and then cuts across.
- **Spines and tabs:** a thick left spine (25) with thin top and bottom bands (6), with a small gap cut into the spine. A notched step in the top edge forms a tab that holds a caption.
- **Rings:** gauges are circles, with arcs of irregular dash (`64 4`, stroke widths 7 to 28), concentric, numbers inside in large Teko.
- **Hairlines:** diagrams and leader lines are thin (1-2) and bright; frames are heavy. There is little in between.
- **Lower console:** a separate panel whose ends cut at 45 degrees, with big rectangular buttons.

## Colour

Only 2-3 hues at once from this family:

- Blues: `#190BE7 #1560F2 #208FE1 #10B9F7 #37A6D1`
- Cyans: `#67CAF0 #93E1FF #B2FFFE #36FEFB`
- Violets: `#502EF7 #954EF6 #AE7FE9`
- Mint highlight: `#47E7C5`, with dark `#002241 #000F1C`

Frame pairs (base / text): `#190BE7/#10B9F7`, `#1560F2/#7FD1FF`, `#502EF7/#93E1FF`, `#47E7C5/#1C3C55`. Picking from these per block gives the "alive" variation. Warm colours such as gold `#FAD146` or pink `#E55882` are rare signal only.

## Type

Teko 300-700. Tracking .01em for labels, .08em for tips. Sizes (at 1920): frame titles 26-30, labels 14-20, ring numbers 40-56, buttons 24-28 weight 500. Key letters bolder than their labels. A readable technical counter like `NX-449.61295_2` belongs somewhere, stepping on each view change.

## Components

- **Nav column or strip** (the starter uses a horizontal strip under the hero): number tile + label bar, with 1-2 tiny indicator dots at the far end, the active row in mint or violet.
- **Leader diagram:** long slender hull following [line-art.md](line-art.md) (`LCARS.ships.profile` in the starter), with contour lines and translucent interior fills, and a fan of leaders to labels; each label has three tiny state dots.
- **Inset zoom:** a chamfered sub-panel with crosshair, magnified piece of the diagram, percentage readout, and a stack of tabs.
- **Waves:** several overlaid sines in a small framed tile with tiny captions. **Perspective tile:** bars receding to a horizon.
- **Particle globe:** square cells in a sphere with radial ticks all round it.
- **Level pills:** small rounded pills with a label and a dot.

## Motion

Long and layered, more cinematic than console:
- Slow rotation with reversals: 140-200s durations, random phase. Rotation rings at 11s and 17s, in opposite directions with a -7s offset.
- Dash slides: animate dash offset with irregular stops, combined with fades. Tick lines at 45s and 135s, wave dots 8.7-11.5s, with delay up to -20s.
- Entrance overshoot: `cubic-bezier(.28,-.05,0,1.06)` over 1200ms. Otherwise 200/400/800ms ease-out.
- Blink classes last 700ms.
- **Loader:** a chamfered panel, large title with a subtitle, a core ring, 3 dots, and 32 tiny glitch dashes (10x2, every third 32x1) drifting along a 640 span in an 8s irregular loop, half of them reversed, with random negative delays. Intro counts down about 10s with timed steps.

## Blur and glow

Allowed in small amounts on rings and the core: Gaussian blur 2-8, brightness 1.5. Frames stay crisp.

## Red alert

Frame hue swings red with a blink and an alarm track that can be muted. Rings keep moving. Brightness (.6-2) and hue-rotate settings for whole-page mood changes are a good addition; the starter does not include them.
