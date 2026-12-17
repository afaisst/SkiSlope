# ⛷️ SkiSlope

**A 3D ski racing game that runs in your browser, with a few surprises on the way down.**

Pick a slalom or downhill course, push out of the start house on green, carve through the gates, and try not to get caught by the Yeti.

*Created by Andreas Faisst.*

![Racing past the safety nets](docs/screenshots/hero.jpg)

## Play

No install and no build step. The game is plain HTML and JavaScript with a local copy of three.js.

1. Download or clone this repository.
2. Open `index.html` in a modern browser (Chrome, Edge, Firefox or Safari).

That's it. It also works offline. If your browser refuses to load the scripts from a local file, serve the folder instead, for example with `python3 -m http.server` and then open <http://localhost:8000>.

## Features

- **Endless slopes.** Every slope number (1 to 999) generates its own course: curves, steep pitches, rollers and jumps. The same number always gives the same slope, so you can race a friend's time.
- **Two disciplines.** *Slalom*: about 1.1 km of tight giant-slalom gates. *Downhill*: about 2 km, wide gates, big rollers and 2 to 3 jumps.
- **Real ski physics.** Edge grip and carving, skidding, air drag and tucking, icy snow in the shade, deep powder off the piste that slows you down, and wind that changes every run.
- **Race day atmosphere.** A start house with countdown lights, sponsor boards (all made up), cheering crowds, elastic safety nets, snow cannons and photographers who take an action shot of your run.
- **Tricks.** Pop off rollers and kickers, throw backflips and 360s, and collect style points. Land crooked and you crash.
- **Wildlife.** Deer and mountain goats graze in the deep snow. And in most races there is a Yeti, who will try to cut you off.
- **Weather and graphics settings.** Sunny or snowing (with snow-loaded trees and fresh dusting on the piste), plus Fast, Normal and Most details graphics levels.
- **Split times and personal bests** saved per slope in your browser.

| | |
|---|---|
| ![Main menu with the slope map](docs/screenshots/menu.jpg) | ![The Yeti blocking the piste](docs/screenshots/yeti.jpg) |
| *The menu: every slope is drawn by steepness* | *Who's that on the piste?* |
| ![Backflip off a roller](docs/screenshots/backflip.jpg) | ![The Yeti giving chase](docs/screenshots/yeti-chase.jpg) |
| *Backflip off a roller* | *Swerve, or get caught* |
| ![Start house with sponsor banners](docs/screenshots/start-house.jpg) | ![Finish area with crowds](docs/screenshots/finish.jpg) |
| *Start house: wait for green* | *The finish area* |
| ![Deer in the deep snow](docs/screenshots/deer.jpg) | ![Racing in snowfall](docs/screenshots/snowing.jpg) |
| *Local residents* | *Racing in fresh snow* |

## Controls

| Key | Action |
|---|---|
| `←` `→` | Steer. Hard turns at speed skid and scrub speed. |
| `↑` | Push with the poles when slow, tuck when fast. |
| `↓` | Brake: snowplow when slow, skid stop when fast. |
| `Space` | Hold to crouch, release to jump. |
| `Space` then `↑` | Backflip (tap `↑` while crouched or just after the jump). |
| `Space` then `←` / `→` | 360 spin (press in the air, just after the jump). |
| `P` | Pause |
| `R` | Restart the run |
| `Esc` | Menu |
| `N` | Random slope (in the menu) |
| `H` | Show or hide the controls box |
| Mouse | Drag to look around, wheel to zoom, double-click to reset the camera. |

## Racing rules

- **Start.** Push (`↑`) up to the start wand and stand still. Red, red, green: go! The clock starts when your boots open the wand. Go through early and it's a false start.
- **Gates.** Pass each gate on the outside of the turning pole. Skiing through the panel rips it out (+5 s, slows you down and may make you fall). Missing a gate costs +5 s.
- **Falls end the run.** Turning too hard on ice, hitting trees or animals, bad landings, hitting the safety net fast, or meeting the Yeti all end in a *Did not finish*.
- **Splits.** Three split times on the way down are compared with your best run on that slope.
- **Style points** are counted separately from your time: air time, backflips (double for more), 360 / 720 / 1080 spins. Only clean landings score.

## The racer

![Racer poses: stance, tuck, snowplow, skid, jump and fall](docs/screenshots/racer-poses.jpg)

The skier is a skinned 3D model with two-bone IK legs, posed every frame for carving, tucking, snowplow, skid stops, pole pushes, jumps, tricks and falls. Choose a female or male racer and your outfit colours in the menu's *Player* tab.

## How it's built

- [three.js](https://threejs.org/) r128 (bundled in `lib/three.min.js`), no other dependencies and no build step.
- `index.html`: the game itself: course generation, snow and terrain shaders, physics, trees, weather, wildlife, Yeti, HUD and menus.
- `racer.js`: the skinned racer model and its poses.
- `arena.js`: start and finish areas, crowds, sponsor boards, photographers and snow cannons.
- Settings and best times are stored in your browser's `localStorage`.

The full history of how the game grew, round by round, is in [docs/DEVLOG.md](docs/DEVLOG.md).

## Credits

- Game by **Andreas Faisst**.
- 3D rendering with [three.js](https://github.com/mrdoob/three.js) (MIT License).
- The racer's body shapes, skeleton and IK are adapted from the "slop-newyork" pedestrians by Mr.doob (MIT License).
- All sponsor and brand names in the game are made up.
