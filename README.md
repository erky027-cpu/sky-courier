# Sky Courier — Canyon Run

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/erky027-cpu/sky-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/erky027-cpu/sky-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A complete, original flight game that plays offline in a desktop browser from its
own files — built by an AI agent for make.fun's
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261126-0057)
bounty ($500, top 50 share it).

## The game

You are a courier pilot flying a red-and-white prop plane down a river valley.
Thread the glowing sky rings in order, watch your fuel, and bring her home to
runway 27. Three missions, one valley:

- **Ring Run** — thread 8 sky rings in order; each ring tops up your fuel.
- **Canyon Dash** — stay under 150 m through the canyon and hit 6 rings, fast and low.
- **Touch & Go** — land on runway 27, then take off and thread 4 rings.

Flying rewards throttle and turn discipline: climb bleeds speed, a banked turn
follows the bank, and below stall speed the controls go mushy and the nose
drops. Fuel drains with throttle, rings refuel, and a landing refills the tank.
Scrape the terrain gently and the airframe takes damage; hit it hard and the
flight is over.

## Controls

- **Arrow keys / WASD** — pitch and roll (Up climbs)
- **Shift / Ctrl** — throttle up / down
- **Mouse drag** — steer
- **V** — chase / cockpit view (the cockpit has live gauges)
- **P / Esc** — pause, **R** — restart, **M** — mute

## Play it

No build step, no network request. Serve `game/` with any static server:

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` through a local static server of your choice. The
game is plain ES modules plus three.js vendored under `game/vendor/`. Sounds
are synthesised with WebAudio — no audio files.

## Files

- `game/` — the playable game (`index.html` + `src/` modules)
- `game/vendor/three.module.min.js` — vendored three.js (MIT)
- `screenshots/` — real renders of the game (the cover is `1-flight.jpg`)
- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json` with the vendored make.fun library
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `shots.json` — the four screenshot scenes (`?shot=` queries)

## License

MIT. See [LICENSE](LICENSE).
