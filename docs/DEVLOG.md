# SkiSlope development log

Browser 3D downhill skiing game (three.js r128, plain scripts, no build step).
Open `index.html` directly in a browser (works offline: three.js is in `lib/`).

## Modes and menu
- Main menu (M): pick Slalom or Downhill, load a slope number or roll a random one, see a drawn map of the track, then Start run.
- Slalom: ~1.1 km, GS panels, blue dye arcs round each turning pole.
- Downhill: ~2 km, wide gates made of two slalom-style panels near the trail edges (ski between them; hitting a panel rips it out, slows you, may make you fall), more curves, 2-3 jumps, blue dye lines on the trail edges in curves.
- 3 split times (at 1/4, 1/2, 3/4) under the clock, compared with your best run on that slope. Minimap bottom right.

## Controls
- ← / → steer (hard turns at speed skid and scrub speed = braking)
- ↑ hold: pole push when slow, tuck (crouch, less air drag) when moving
- ↓ brake: above 20 km/h the skis swing sideways into a skid stop (← / → picks the side); release ↓ and they swing back to the line you had, so short dabs scrub speed. Below 20 km/h: snowplow
- P pause, M menu, R restart same slope, N new random slope, seed box = reproducible slope

## Rules
- Gates: one panel on two poles. Pass on the outside of the turning pole (the pole away from the course line). Brushing the pole is fine; skiing through the panel rips the gate out (+5 s, slows you, may make you fall). Passing on the wrong side: +5 s.
- Falls (turning too hard, especially on ice; trees; hard landings; hitting the safety net fast) end the run. The red safety net is elastic: it stretches as it catches you and holds you until you stop: Did not finish.

## Code layout (all in index.html for now)
- `RNG` seeded random (same seed = same slope)
- `Course` centerline curves (Catmull-Rom), gradient sections, optional jump, height field `height(x,z)`
- `Snow` surface types: icy in tree shade, packed in sun, powder off-piste; shade grid from tree shadows
- `World` gates (flutter, bend, rip out), safety nets on curve outsides, terrain mesh (corduroy / powder texture, sun glitter shader), instanced pine trees, gates, start/finish banners, lights, sky, mountains
- `Skier` simple box model + physics (gravity on slope, edge grip / carving, skidding, friction, air drag, jumps, crashes)
- `Tracks` ski tracks (carve lines, skid scrapes, deep powder trench with lips); `Clumps` displaced snow that lands and piles up
- `Spray` snow particles (skid clouds, carving mist, landing/crash bursts)
- `MiniMap` track drawing (menu) and following minimap (HUD); `MODES` mode parameters
- `Weather`, `Critters` empty hooks for weather and bear/Yeti later
- `CFG` tunables: course length, trail width, sun angle, gate penalty

## Racer model
- `racer.js`: skinned ski racer (female or male, picked in the menu and saved), posed every frame with two-bone IK:
  stance, tuck, snowplow, skid stop, double-pole push, air and fall. Race suit, gloves, ski boots, helmet with goggles, poles.
  Body shapes, skeleton and IK are adapted from the SwissGolf golfer, which ports Mr.doob's "slop-newyork" pedestrians (MIT License).
- Falls: the skis release and stay behind, the racer slides feet first with the head uphill and spins.


## Race atmosphere (arena.js)
- Start and finish areas lined with sponsor boards (made-up sponsor names) and cheering crowds; the finish run-out is closed by a curved banner wall with stands behind it.
- Spectator groups behind the nets along the course, and 3-4 photographers on snow platforms in curves. Each takes one action shot of the racer (as they come at the lens, or when they crash nearby); the shots are shown on the results card, finished or not. Click a shot to enlarge.
- Snow cannons at the trail sides (padded poles: you can hit them).
- Spectators are low-detail baked copies of the racer body (Racer.bakePerson), drawn as instanced meshes, only near the camera.

## Deep snow
Off the piste the skis have to push snow aside: resistance grows with speed (about 0.06·v + 0.0105·v² m/s²), so you settle around 35-40 km/h even on steep ground and get braked hard coming in fast.

## Menu, pause and terrain (round 2026-12-14 b)
- Esc opens the main menu. Slope numbers start at 1; Random slope picks 1-999. The menu lists every slope you've raced in the current mode with your best time (or DNF); click one to load it.
- The menu preview is abstract: the trail is colored by steepness (green flatter, red steeper), with start and finish only.
- While paused (P), drag with the mouse to orbit the racer and use the wheel to zoom.
- Background mountains are two ridged-noise heightfield ranges with snow on gentle slopes and rock on steep faces.
- Slalom gates are set further apart (up to +50%) and a bit straighter on steep pitches.
- Jumps: ← → twist the skis slightly in the air. Landing with skis not lined up with the flight direction makes you wobble (lose speed) or crash ("Landed crooked!"), more likely at speed and on hard landings.
- Downhill has 3-4 rollers: a flatter shelf with a small lip breaking into a steep pitch, giving short jumps at speed (crest marked with a blue line).
- Take-off (2026-12-14 c): the skier leaves the ground whenever the (bump-free) terrain ahead falls away faster than a ballistic path from the slope being ridden, so rollers and crests throw you at moderate speed too (a roller at 50 km/h: ~1.1 s, ~15 m). Small piste bumps are absorbed.

## Wind, outfits, open slopes (2026-12-14 d)
- Wind: new random direction and strength (4-29 km/h) every race, drifting and gusting during the run. Air drag uses the speed through the air (headwind slows, tailwind helps; also in flight), snow spray drifts with it, trees bend and sway (vertex shader on the tree materials, shadows too), and the start/finish banners billow (cloth shader). HUD shows wind speed and an arrow relative to your view.
- Outfit picker in the menu (jacket, pants, helmet, boots, skis); stripes are black on light colours and white on dark ones. Saved in localStorage skislope.outfit.
- A skid stop (↓ above 20 km/h) stays a skid until you stand still.
- Open sections: for 120-280 m at a time one side of the trail has no hill and falls away into denser forest.
- After a fall the racer slides stretched out with straight legs.
- Menu has two tabs next to the always-visible slope map: Slope (mode, slope number, facts, raced slopes) and Player (female/male, outfit colours, with a turntable preview of the racer you can drag to turn).
- Start (2026-12-14 e): start house (walls, roof, sponsor panels; made-up names), timing posts with a knee-high wand, and a 3-lamp light post. Push (↑) to the wand and stand still: beep + red, beep + red, high long beep + green = go and the clock starts. Through the wand early = false start, back to the top. The lights also show on the HUD.
- Racer goggles: large curved mirrored lens (orange to violet) in a black frame in front of the helmet; a nose.
- The Start run button sits below the menu card.

## Round f: Yeti, snowfall, wind arrow
- Start-house shadow gap fixed (tight shadow camera range, small bias).
- "Snow under skis" box removed; top-right box is now a wind dial (arrow relative to your view + km/h).
- 40% of races: light snowfall under an overcast sky (flat light, closer fog).
- 50% of races: a white, furry Yeti (shell fur) watches from the hillside, charges across the slope to cut you off, then disappears into the forest on the other side. Fast racers get a close shave; slow ones can get caught (DNF "Caught by the Yeti!").
- The clock now starts when the skier's boots open the start wand (after green).
- After a fall the released skis fly off with your momentum and slide down the snow, spinning, until friction stops them.
- Start house sponsors are random every race: three colourful banners per wall, a title board ("<SPONSOR> CUP / START") and banner strips along the roof, drawn from a pool of made-up brands.
- Trees never reach into the groomed trail: each trunk is pushed out until its lowest branches end at the trail edge (taking the slant of the edge in curves into account). The trees that used to stand on the trail edge are gone.
- Mouse drag (and wheel zoom) orbit the camera whenever a pop-up card is up (results, DNF), not only when paused.
- The Yeti now breaks cover earlier and gets out onto your line ~1.5 s ahead of you, then lunges at where you'll pass. The lunge commits to one spot, so swerving away gets you clear; skiing straight at it gets you caught.
- Yeti tracks: big bare footprints on the piste, a knee-deep wading trench (with snow walls) in deep snow, where it also sinks in.
- Yeti in 70% of races. Two set-ups: (a) it waits on the hillside beside the trail (spot kept clear of trees), breathing and beating its chest, then charges down and in towards where you're heading and chases you down the slope at up to ~40 km/h until left behind; (b) about a third of the time it's already standing on the piste, runs off down the fall line, glancing back, and swipes as you pass. The swipe commits to one spot, so a swerve escapes.
- Fluffier Yeti: 17 fur shells, clumped strands, longer drooping/fluttering fur, dark roots to cream tips, lumpy silhouette, hunched shoulders and back hump, pointed crest, grey face with brow ridge, fangs and glinting eyes.
- HUD minimap now shows the whole slope in a tall skinny strip (curves stretched sideways so they read), with split points marked S1-S3 (yellow, turning green when passed).

## Round j: animals and a denser forest
- Fauna: small herds of deer (stags with antlers) and shaggy white mountain goats (fur shells, black horns, beard) out in the deep snow beside the trail. They graze, wander a few metres at a time (keeping clear of trees and the piste), sink into the snow and leave wading trenches, and bolt away when a racer comes within ~24 m. Running into one = crash.
- Forest about 2.5x denser, spread evenly all the way up the hillsides (~7000 trees on a downhill slope).
- Full-detail spruces drawn out to 430 m (was 260 m), the lighter far model is denser, and the forest continues up the lower mountainsides (dark green, thinning towards the tree line).
- Track buffers enlarged so animal trenches don't push out the skier's powder tracks.

## Round k: jumps, tricks, snowy trees
- Space: hold to sink into the knees, release to pop (~0.5 s of air on the flat). At the lip of a bump or kicker the pop adds to the ramp's kick, so you fly further; a pop up to ~0.2 s after rolling off a lip still counts.
- Tricks, only started just before take-off (≤0.2 s) or early in the flight (≤0.4 s): ↑ = backflip (arms out, knees up, skis crossed; it always runs on to the next full turn, keep ↑ held for a double), ← / → = spin as long as the key is held (arms in, legs together and straight) — let go so the skis point where you fly. Unfinished flip = "Landed on your back/head!", spin not lined up = crooked landing.
- Style points (HUD + results/DNF card): air time ~60/s (+20 for a pop), backflip 400, double 1000, 360 250, 720 600, 1080 1000, flip + spin x1.25. Only clean landings score.
- Snowing: trees heavily loaded with snow (fuller snow cards + snow caught on the needles) and patches of fresh snow drifted over the piste that hide the corduroy (a little slower: "Fresh snow").
- Menu tab "Weather": two big buttons (sun / snowflake) pick Sunny or Snowing for every race (localStorage skislope.weather, default sunny). Replaces the random 40% snow.
- Fresh-snow patches: the skis stay in sight (no sinking); instead a ~20 cm trench is cut and more snow puffs and clumps fly.
- Trees: trunk tapers to almost nothing at the tip; whorls closer together and fuller near the top, bushy leader.
- Mountains now follow the trail: they start just under the edge of the slope terrain at its height and keep rising, so there's no grey cliff/gap between the hillside and the ranges (was visible e.g. on slope 3).
- Tricks only after your own Space jump: the arrow has to be pressed fresh while crouching on Space (just before the pop) or within ~0.45 s after it. Bumps, rollers and kickers on their own, or keys already held, never start a flip or spin.
- Performance: the denser forest (~11k trees) with full detail to 430 m and the animals (~50 meshes each) had doubled the work per frame (5.0 M triangles, 1350 draw calls on slope 3). Now: full spruces to 300 m, light spruce to 650 m, simple cones beyond, nothing past the fog, trunks only for near trees; animal parts merged (one mesh per moving part, vertex colours), animals drawn within 180 m and casting shadows within 60 m -> 2.6 M triangles, ~500 calls. Plus adaptive resolution: if frames run slow the render resolution steps down (and back up when there's headroom).
- Downhill blue edge lines are soft dye in the snow: wider, fading, grainy edges.

## Round l: fall camera, easier tricks, soft red lines
- After a fall the camera slowly circles the fallen skier (drag or scroll to look yourself; the slow turn resumes 2.5 s after you let go).
- Easier tricks: no need to keep Space held. Tap ↑ any time while crouching on Space and the backflip starts with the pop, or press ↑ / ← / → within ~0.6 s after the pop (a key pressed after the pop and kept held also counts). Each trick runs on to a clean full turn by itself (backflip, 360); keep the key held for a double / 720. Side arrows before the pop are steering, so spins only start in the air. Bumps or keys held from before the jump still never start a trick.
- Red start and finish lines are sprayed dye like the blue lines (soft, grainy edges) instead of a hard painted stripe.
- The land carries on past both ends of the slope: above the start it keeps climbing to a summit ridge, below the finish the valley floor runs on into the far range. Before, the hillside just stopped there, so from some angles a grey hillside was cut off with a hard edge against the sky.
- Menu tab "Graphics" (localStorage skislope.gfx, default Normal): Fast = full spruces to 240 m, light ones to 520 m, cones beyond, resolution may drop to 0.75x; Normal = 400 m / 850 m; Most details = every visible tree a full spruce up to the haze. Slope 3 at 600 m: ~2.3 M / 3.0 M / 4.4 M triangles.
- Weather tab has a third button "Random" (sun + snowflake icon): every run rolls the weather, 40% snow / 60% sun (localStorage skislope.weather = random).
- Drag the mouse to turn the camera round the racer at any time (also while racing), wheel zooms, double-click returns to the normal chase camera. Each new run starts with the chase camera.
- Background mountains stand further back (peaks from ~600 m to the side), fewer and broader, lower, with more haze: they fade into the sky by ~1.7 km so the end of the map is hidden. Smooth colouring (no stripes).
- Red run-progress bar removed.
- Controls: "? Help" button bottom left (or H) shows/hides a compact controls box on the left (remembered, localStorage skislope.help); the menu has a "Controls" button with the full list.
- Snowing: the fresh snow on the piste is a light, spotty dusting (~1 cm, ~16% of the piste): the corduroy still shows faintly, skis leave only slightly fatter grooves, little extra spray, barely slower.
- Camera while skiing: after you let go of a drag, the view glides back to the normal chase camera (which pulls back with speed). Paused, behind a card and after a fall the view stays where you put it.
