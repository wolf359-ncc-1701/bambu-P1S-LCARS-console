# Ship line art

In console and vanguard, a vessel blueprint is usually the identity of the screen. If the subject is a ship, station or vehicle, draw it large and make everything else serve it. A generic diagram in its place loses the character of the style, as does a simplified logo-like ship.

`assets/lcars-ships.js` has two worked examples: `LCARS.ships.plan` (top-down) and `LCARS.ships.profile` (side view). Use them directly, or copy their structure for a new vessel.

## It is an MSD, not an illustration

The ship drawing in an LCARS console is a **Master Systems Display**: a fixed viewpoint (usually top-down or profile) and a cutaway in which every region is a ship system, simplified into flat blocks. Draw it so it can be wired up:

- Group each system's geometry (warp core and its spine, each nacelle and its coil bank, pylons and conduits, impulse deck, phaser strips, bridge, saucer compartments) and give it `data-part`. `LCARS.ships.plan` returns these groups as `parts`.
- Draw the lines that should change state in `currentColor`, so `LCARS.core.bindMsd` can recolour a system by setting one attribute.
- Place the parts where the engineering puts them:
  - the core sits on the centreline of the engineering hull;
  - the plasma conduits run through the pylons to the nacelles;
  - impulse sits at the aft edge of the saucer;
  - the bridge is at the saucer's centre;
  - the deflector faces forward on the secondary hull.
- Powering up and cascading faults then follow the systems graph (see [framework.md](framework.md) §4), so the display behaves like the ship rather than like random blinking.

## The recipe

Draw in this order, so each layer sits on the one before:

1. **Silhouette first, as a path.** Get the shape right at thumbnail size before adding anything. It needs a clear front, distinct masses and a thin connection between them. Curves meet in deliberate corners; small hooks and steps stop it looking like a logo.
2. **Black fill**, so the hull hides anything behind it. Clip all interior layers to the silhouette.
3. **Tinted compartments.** Flat fills from the dark end of the ramp at mixed opacities (.35 to 1). Merge grid cells irregularly so they read as rooms, and leave some empty.
4. **Structure lines**: rings, bulkheads, section joints.
5. **Hairline detail**: room outlines, deck contours, ticks, windows. It only rewards a close look.
6. **A few bright solids.** Machinery blocks in the brightest tint give the whole drawing its contrast, and they should be asymmetric in size.
7. **One moving element and one focal point**: a coil bank run, a reactor, a fault region.
8. **Heavy silhouette stroke last**, so it stays crisp over everything.

## Line weights

Use about four distinct weights on a 1920 stage, and no others:

| Role | Weight |
|---|---|
| Silhouette | 5-7 |
| Structure | 2.4-3.4 |
| Rooms and details | 1-1.6 |
| Ticks and frames | .7-.9 |

Most amateur line art fails by using one weight everywhere.

## Useful tricks

- **Contours:** repeat the hull path with `scale(1 k)` about its centre line, with `vector-effect: non-scaling-stroke`. It gives a side view real volume for very little code.
- **Polar rooms:** build a round section from rings of sectors with merged spans, then overlay hairline room outlines that don't align with them.
- **Tick rim:** a fine scale just inside a curved edge makes it read as engineered.
- **Halo:** for alert, draw the silhouette behind everything with a wide red stroke. It gives an even offset outline with no geometry work.
- **Leaders** end on the part they name, and run at right angles or with one 45-degree break.

## Rights

Draw an original vessel. Don't trace or reproduce a specific franchise ship, or another artist's schematic, even when asked. Learn their proportions and methods instead, and say so. If the user has line art of their own, load their SVG in place of the `LCARS.ships` call and keep it out of anything distributed with the skill.
