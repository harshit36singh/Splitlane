# Splitlane

A cel-shaded 3D motorcycle traffic racer that runs in the browser. Hold the throttle, thread the traffic, unlock five bikes across five zones, or duel a friend over lava.

![Splitlane](screenshot.png)

## Controls

| | Throttle | Steer | Brake |
|---|---|---|---|
| Keyboard | ↑ / W / Space | ← → / A D | ↓ / S |
| Touch or mouse | Hold | Slide | Release to slow down |

`C` camera, `P` pause, `M` sound.

## Hellfire Duel (2 players)

Shove the other rider off a crumbling road into the lava. First to 3 rounds.

- **Online**: Make a room, send the link or the 5-letter code. Browsers connect directly to each other through PeerJS (free public matchmaking server, no backend needed).
- **Same keyboard**: P1 `A` `D` + `Space`, P2 `←` `→` + `Enter`
- **Practice vs bot**

## Run locally

No build step. Serve the folder over HTTP (opening `index.html` directly will not work):

```
npx serve .
```

## Files

- `index.html`: menus, HUD and styling
- `game.js`: riding, traffic, scoring, cameras, zones, sound
- `art.js`: shaders, ink outlines, bikes, riders, shops, trees
- `duel.js`: Hellfire Duel, its simulation and online play
- `models.json`: traffic and prop models, see [CREDITS.md](CREDITS.md)

## Deploy

Static site: on Vercel, import the repo with the "Other" preset and no build command.
