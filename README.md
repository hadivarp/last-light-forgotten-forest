# last-light-forgotten-forest

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/hadivarp/last-light-forgotten-forest/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/hadivarp/last-light-forgotten-forest/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**LAST LIGHT — Forgotten Forest** is a top-down survival game that runs in a desktop
browser from its own static files, offline, with no build step. Gather wood, stone,
berries and fiber by day; craft a torch, a stone axe, a campfire, a lean-to and a ward
totem; build a camp before dusk; and hold the dark back through the night while Hollows,
Bramblehogs and Gloom Stalkers circle the firelight. Every pixel and every sound is
generated in code — the game ships no image, audio or font file.

## Run it

```sh
node serve.ts   # then open http://localhost:8080 in desktop Chrome
```

Or open `game/index.html` through any static HTTP server. Nothing is fetched from the
network at any point.

## The loop

Light is the whole game. A third survival meter, **Light**, drains whenever you stand in
the dark and refills in firelight, so night is not a reskin of day — it is a timer.

- **Gather** trees, boulders, berry bushes and ferns with **E**. A stone axe doubles what
  a tree or a boulder gives.
- **Craft** (**C**) a torch, an axe, a campfire, a lean-to and a ward totem.
- **Build** (**F**, then click) with a ghost that shows the light a fire would throw, so
  you can plan a camp before you spend the wood.
- **Spend one thing to save another**: a campfire eats wood to keep burning, roasting
  berries on it costs more of the same fuel, a torch burns down as you carry it, and
  sprinting burns hunger. The wood pile buys light, food and escape — never all three.
- **Fight** with the mouse. Every creature telegraphs its strike with a halo; the two
  night kinds flee bright light and will not cross a ward totem, so a well-built camp
  is a real answer to the night rather than a decoration.

## Controls

| | |
|---|---|
| WASD / arrows | move |
| Shift | sprint (costs hunger) |
| Mouse + left click | swing |
| E | gather, feed a fire, rest in a lean-to |
| R | roast berries on a lit fire |
| F | eat, light a torch, or place the selected build |
| 1 – 7 | choose a hotbar slot |
| C | crafting book |
| M | mute |

## Layout

`main.ts` hands the entry in: it copies `game/` and `screenshots/` to `/output` and
writes `dossier.json` with the kit's vendored library. The game itself is 29 source
files under `game/`, one job each — `worldgen.js` grows the island, `lighting.js` owns
the darkness, `enemies.js` holds the creatures and the spawn director, `sprites.js`
draws every pixel in code, `audio.js` synthesises every sound with WebAudio.

## Licence

MIT. All art, sound, names and content are original.

---

<sub>Entered on [make.fun](https://make.fun/?ref=retbc8yy&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
