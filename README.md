# Sky Courier: Aurora Run

A complete browser flight game in pure HTML5 Canvas — no libraries, no
images, no web fonts, no network requests. Open `game/index.html` in any
modern desktop or mobile browser (it also runs from `file://`) and fly.

## The mission

One continuous flight with a beginning, a middle and an end:

1. **Take off** from runway 09 — spool the throttle up, keep her straight,
   rotate past 60 kt and climb away.
2. **Thread all 8 sky rings** scattered along the valley and **collect
   stars** on the way, while staying clear of wind turbines, radio towers
   and hot-air balloons.
3. **Land on runway 27** — gear down, flaps full, follow the approach
   lights and PAPI glide-slope indicators, flare, touch down in the white
   bars and brake to a stop.

Scoring rewards a clean takeoff (+500), every ring (+1000), stars (+150),
a soft, centred, on-speed touchdown (up to +2000) and a fast mission
(time bonus), with an S/A/B/C/D grade on the results screen. Overshoot
the runway and you go around for another approach (−300). Stall, clip an
obstacle, land gear-up or arrive too hard and the flight ends early.

## Controls

| Input | Action |
|---|---|
| `Shift` / `Ctrl` (or `+` / `−`, mouse wheel) | throttle up / down |
| `↑` `↓` or `W` `S` | pitch — climb / descend |
| `←` `→` or `A` `D` | bank and turn |
| `G` | landing gear up / down |
| `F` | flaps — up / takeoff / full |
| `Space` | wheel brakes on the ground |
| `P` or `Esc` | pause |
| `M` | mute |
| `R` | restart flight |
| `Enter` | start / fly again |
| Mouse drag | steer and pitch |
| Touch pads | appear automatically on touch devices |

Throttle discipline matters: the engine spools rather than switches, the
nose will not lift below rotate speed, flaps lower the stall speed but add
drag, and the gear must be down before touchdown.

## Instruments

Round airspeed (kt) and altimeter (ft) gauges with needles and digital
readouts, a compass tape, throttle bar, vertical-speed readout, gear and
flap indicator lights, a flight-path marker, a mission checklist, an
objective marker with distance, and stall / gear / sink-rate warnings.

## How it is built

The world is a pseudo-3D segment renderer on Canvas 2D: projected ground
strips form fields, a winding river, two marked runways with edge lights,
threshold piano keys, touchdown bars, approach lights and PAPI lights,
plus trees, hangars, a control tower, mountains and parallax clouds. The
aircraft is drawn from a rear three-quarter chase view with a glass
canopy, panel lines, livery, deflecting flaps and ailerons, retractable
gear, prop blur, navigation lights, exhaust particles and a ground
shadow. The horizon rolls against the plane when you bank. All sound —
engine, wind, chimes, warnings, touchdown — is synthesised with WebAudio;
there are no audio files.

Source is split by responsibility under `game/js/`:

- `world.js` — course layout: runways, rings, stars, obstacles
- `terrain.js` — pseudo-3D world renderer and projection
- `plane.js` — aircraft drawing, shadow and particles
- `hud.js` — instruments, mission card, warnings and overlays
- `audio.js` — WebAudio synthesis
- `main.js` — game state, flight model, input and mission logic

Classic scripts (not ES modules) are used deliberately so the game runs
offline from `file://` as well as from any static host.

## Repository layout

```
main.ts                  submission builder (Node 22, standard library only)
LICENSE                  MIT
vendor/makefun-game.ts   make.fun game kit (see note below)
game/                    the static, offline game
  index.html
  css/style.css
  js/                    world / terrain / plane / hud / audio / main
screenshots/             menu.png, takeoff.png, flight.png, landing.png
```

`node main.ts` copies `game/` and `screenshots/` into `/output` (or
`$MAKEFUN_OUTPUT_DIR` for local runs) and writes `dossier.json` via
`buildDossier` from `vendor/makefun-game.ts`.

> **Note:** `vendor/makefun-game.ts` currently contains a clearly marked
> placeholder that fails loudly. Replace it with the official make.fun
> game kit file, exactly as downloaded, before building the submission
> dossier.

Screenshots are real renders of the game (1280×720 PNG, each under
256 KiB), captured from representative moments: menu, rotation on
takeoff, banking toward ring 3, and final approach to runway 27.
