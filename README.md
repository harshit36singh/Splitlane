# Splitlane

A cel-shaded 3D motorcycle and car traffic racer that runs in the browser. Hold the throttle, thread the traffic, unlock five bikes and four cars across five zones, or fight up to 7 friends over lava.

![Splitlane](screenshot.png)

## Controls

| | Throttle | Steer | Brake |
|---|---|---|---|
| Keyboard | ↑ / W / Space | ← → / A D | ↓ / S |
| Touch or mouse | Hold | Slide | Release to slow down |

Follow the pink **racing line** to build your multiplier faster.

`C` camera, `P` pause, `M` sound.

## Heat Run

Drive winding roads with the police after you. Heat climbs from 1 to 5 and brings more cars, heavy SUVs, roadblocks and spike strips.

- `↑` go, `↓` brake, `← →` steer, `Space` or `Shift` nitro, `F` slow motion
- **Drift**: stay on the throttle and hold `←` or `→` through a bend. A tap only changes lane. Let go to straighten up, or flick the other way to link the next drift. Brake while turning to break loose sooner.
- Drifts earn bounty and refill nitro and slow motion. Hit something and the drift is lost.
- Ram police into wrecks, or drive under the spinning target to drop a gantry on them.
- Get far enough ahead to escape and repair. Stop near police and you are busted.
- Touch: hold to go, slide to steer, slide further and keep it there to drift. Nitro and Slow buttons

## Mountain Rally

Two gravel stages against three rivals. The course is new every race.

- **Summit Stage**: 3.6 km over a high mountain. Every crest is a jump, with huge ramps, canyons, tight bends, crowds and a helicopter overhead. Co-driver calls warn you early: `Left 2` is a tight bend, `Right 6` is nearly flat out, a yellow call means a big jump.
- **Green Hills**: 2.7 km with smaller hills and easier ramps.

Controls:

- `↑` go, `↓` brake, `← →` steer, `Space` nitro
- Hold a turn on the throttle to power-slide, which slowly fills nitro
- In the air: `↓` backflip, `↑` frontflip, `← →` spin, `Space` superman (bikes) or barrel roll (cars)
- Landing stunts fills the nitro tank. Land upright and facing forward, or you crash.
- Touch: hold and slide to drive, swipe in the air for stunts, Nitro button

## Hellfire Duel (2 to 8 players)

Shove the other riders off a crumbling, winding road into the lava. Last one riding takes the round, first to 3 wins.

- **Bends** throw you towards the outside edge, so steer into them. Signs show the direction.
- **Cars** are heavier and hit harder, but they are wide, so wrecks and the narrowing road are a bigger problem.
- **Boost pads** give a burst of speed and recharge your shove.
- **Online**: make a room, share the link or 5-letter code, add bots if you like, press Start. Late joiners enter next round.
- **Same keyboard**: P1 `A` `D` + `Space`, P2 `←` `→` + `Enter`
- **Practice vs bots**

There is no backend. Browsers connect directly to the host through PeerJS, whose free public server only does the matchmaking.

## Run locally

No build step. Serve the folder over HTTP (opening `index.html` directly will not work):

```
npx serve .
```

## Files

- `index.html`: menus, HUD and styling
- `game.js`: riding, traffic, scoring, cameras, zones, sound
- `art.js`: shaders, ink outlines, shops, trees, people
- `bikes.js`: the five motorcycles, their riders and four cars, all original designs
- `heat.js`: Heat Run, drifting and the police pursuit
- `rally.js`: Mountain Rally, its stage, stunt physics and rivals
- `duel.js`: Hellfire Duel, its simulation and online play
- `models.json`: traffic and prop models, see [CREDITS.md](CREDITS.md)

## Deploy

Static site: on Vercel, import the repo with the "Other" preset and no build command.
