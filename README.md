# TUMBLEWORKS — build it. break it. rebuild it.

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ydhikaaa/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ydhikaaa/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox game with a hand-written rigid-body engine — no
copied engine code. Build beams, planks, wheels, balls and boxes; pin them
together with rivets, tie them with ropes, then watch your structures hold
or collapse under their own weight. Bombs optional.

## Play

Serve `game/` with any static server and open it in a desktop browser:

```
node serve.ts
# → http://localhost:8080
```

No build step, no network requests, no assets — every sound is synthesized
with WebAudio.

## Tools (keys 1–0)

| Key | Tool | What it does |
|-----|------|--------------|
| 1 | Grab | Drag bodies around |
| 2 | Beam | Drag between two points — a beam pinned to whatever it touches |
| 3 | Plank | Place a wooden plank (R rotates) |
| 4 | Wheel | Place a wheel |
| 5 | Ball | Place a bouncy ball |
| 6 | Box | Place a box |
| 7 | Rope | Tie two bodies together with a rope |
| 8 | Pin | Rivet two bodies together (breaks under excess stress) |
| 9 | Bomb | Blow things up |
| 0 | Erase | Remove a part |

Space pauses, G cycles gravity (Earth / Moon / Zero-G), C clears the scene,
Del deletes the part under the cursor.

## Challenges

- **Free Play Sandbox** — no rules. Build anything, then break it.
- **Bridge the Gap** — span the canyon with planks and pins, roll the crate across.
- **Topple the Tower** — knock every block off the platform.
- **Reach the Flag** — build a rolling vehicle and roll it past the flag.

## How it works

- `game/src/physics.js` — the engine: circles/boxes, SAT collisions, impulse
  solver, pin/rope/spring joints with stress breakage, sleeping, particles.
- `game/src/world.js` — scenes and the three challenge scenarios.
- `game/src/render.js` — sky, textured ground, materials, joints, HUD.
- `game/src/input.js` — mouse + keyboard tools.
- `game/src/audio.js` — synthesized WebAudio effects.
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=`).
- `game/src/main.js` — boot and the fixed-step game loop.

## Screenshots

The four screenshots in `screenshots/` are real renders of this game's own
code in a headless browser: the sandbox at play, a vehicle mid-flight, the
tower mid-collapse, and the bridge challenge completed.
