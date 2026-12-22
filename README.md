# Splitlane

A cel-shaded 3D motorcycle traffic racer that runs in the browser. Hold the throttle, thread the traffic, unlock five bikes across five zones.

![Splitlane](screenshot.png)

## Controls

| | Throttle | Steer | Brake |
|---|---|---|---|
| Keyboard | ↑ / W / Space | ← → / A D | ↓ / S |
| Touch or mouse | Hold | Slide | Release to slow down |

`C` camera, `P` pause, `M` sound.

## Run locally

No build step. Serve the folder over HTTP (opening `index.html` directly will not work):

```
npx serve .
```

## Files

- `index.html`: menus, HUD and styling
- `game.js`: riding, traffic, scoring, cameras, zones, sound
- `art.js`: shaders, ink outlines, bikes, riders, shops, trees
- `models.json`: traffic and prop models, see [CREDITS.md](CREDITS.md)

## Deploy

Static site: on Vercel, import the repo with the "Other" preset and no build command.
