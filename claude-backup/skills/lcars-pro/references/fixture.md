# Fixture dialect

For an interface that belongs to a physical thing: a lift, a door, a kiosk, a room panel. It does one job. It feels like a manufactured object first and a screen second. Starter: `assets/fixture.html`.

## Principles

- **Object first.** Open on the object: metal doors, plates, bevels. The display is something inside it.
- **One purpose, one state machine.** Say what the single job is and make every element serve it. For a lift: choose, close, travel, arrive, open. Avoid menus.
- **Standing distance.** Primary targets are large, and the current state can be read from across a room.
- **Environment as display.** Wall ribs and lit panels react to state; the whole room is part of the feedback.

## Materials (allowed and required here, unlike console)

Each plate is a stack:
1. Outer shape with radius 20, filled with bronze.
2. 1px ring, `#787775`.
3. Inner shape inset 10 with radius 10, diagonal gradient `#47423C` to `#908E8C`.
4. 1px dark ring, `#32302C`.
5. Black glyphs at 80% opacity, as if engraved.

- Door surface: radial gradient `#4E4A44` / `#514D48` / `#2A2826`, with inset shadow, faint 3px groove borders in 3-13% white, and a large inset rounded outline.
- Bronzes run `#25221E` to `#7E7973`.
- Hint pills: left cap, .2em divider, right cap, white at 20%, dark text.
- Status card: white at 7%, radius 1em.
- LED matrix: small bevelled dots arranged 3-3-2-2 in `#7e7973`.

## Display inside

Shares the three ramps of the console. Make the object's function the hero diagram: in the starter, a tall lift shaft with deck ticks and a moving car, flanked by big destination buttons and a current-deck readout legible from across a room. Connect controls to the diagram with a circuit network, 45-degree routed traces in `#E7442A` to `#FF977B` with small nodes and travelling light; traces mean something (the planned route lights up, the rest stays quiet) and never cross text. Wall ribs at the edges react to state, softly blurred as if behind glass.

Theme presets vary circuit colour: orange, cyan, gray, mixed, gold, colourful.

## Motion

- **Boot:** progress steps 10, 15, 25, 43, 53, 63, 73, 84, 90, 100, each held 150-250ms. Progress ring (r 15, stroke 4, round caps) `#E7442A`, turning `#67CAF0` when complete. "Ready" card with a countdown; a click skips it.
- **Doors:** slide 2s `cubic-bezier(.5,0,.33,1)` to ±101%. Plate shadows follow 1.8s ease with .4s delay. Backdrop fades .4 to 0 over 1.8s.
- **Travel:** environment moves, not the panel. Ribs and streaks accelerate, then decelerate; a deck counter steps; a level bar shows progress. Direction is obvious from the motion.
- **Arrive:** one distinct chime, counter settles, doors open.
- Every state change gets a sound cue when audio is on.

## Colour of red alert

Environment bands go red and pulse; the circuit network brightens; doors can still be used. Safety-relevant functions stay legible.

## Controls

Click or tap, F fullscreen, M audio, T theme (the starter has four: standard, gold, ice, mono). For a real kiosk, persist the theme and audio choice in `localStorage` wrapped in try/catch, and accept URL parameters for them so it can be configured without a UI (the starter leaves this to you). Behind the closed boot doors only mute and fullscreen respond.
