# Sounds

Sampled LCARS computer sounds used by `../lcars-sounds.js`. They come from the repository owner's own licensed sound library. The choice of files follows the owner's library notes:

- `event/`: processing, input_ok, keyok and screen sounds
- `response/`: computerbeep 1, 4, 20, 21, 24, 34, 42-46, 50-55, 73-75, deny beeps, warnings
- `alert/`: alarm03 (alert off) and alert24 (alert start)
- `redalert/`: the recommended red-alert klaxons, rotated between activations, plus a blue alert
- `voice/`: computer voice lines played at the end of autopilot events

Event-to-file mapping lives in the `MAP` table in `lcars-sounds.js`. Before redistributing this folder, check that you have the right to do so.
