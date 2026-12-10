# California Speed

A browser-based training simulator for California Speed. Play a full match against a configurable opponent or isolate a skill in one of six drills. Games, preferences, and results stay on the device.

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. Use `npm run build` for a production build and `npm run preview` to serve it locally. The application requires no backend, remote fonts, or remote card assets. A flat tabletop fallback is available when WebGL 2 is unavailable.

| Input | Action |
| --- | --- |
| Q W E R | Top row, left to right |
| A S D F | Bottom row, left to right |
| Click or tap | Cover the selected pile |
| Escape | Pause or resume |
| Space | Submit “No match” in Visual Scanning and Benchmark |

Settings includes key remapping, optional physical placement delay, table effects, and placement sounds. Leaving the gameplay page or hiding the tab pauses the game. Restart repeats the original seed.

## Rules

Shuffle 52 cards and give each side 26. Both sides deal four face-up cards into their respective rows. A match is two to four exposed cards of the same rank, anywhere across both rows. Cover each matching card with the next card from your hidden draw pile. Both sides can act simultaneously. The first to run out of cards wins. When no matches remain, each side collects its own four stacks underneath its draw pile and redeals. [Pagat’s California Speed rules](https://www.pagat.com/patience/california_speed.html)

The simulator fixes collection order within each stack and picks the order of the four collected stacks with a seeded RNG. A cover reserves the exact exposed card and deal. It never substitutes the new card at that position. A started group remains eligible for its original members during a 1,050 ms continuation window, refreshed by each cover. A nearby opposing input can contest the same originals. Competitive play keeps match targets unmarked.

## Opponent

The bot operates through an observation interface containing exposed cards, current opportunities, draw-pile counts, and recent public placements. Separate seeded streams drive the deck and each bot. Recognition is sampled from a bounded distribution, with distance and optional fatigue affecting scan time. A missed scan may be picked up on a later pass. Decisions weigh discards, physical reach, estimated motor duration, rival activity, and which side collects a pile. Every motor action checks legality again before placement.

| Preset | Base recognition | Base placement per card | Miss per scan |
| --- | ---: | ---: | ---: |
| Beginner | 1000–1800 ms | 300–500 ms | 25% |
| Casual | 650–1100 ms | 200–350 ms | 15% |
| Intermediate | 400–700 ms | 120–220 ms | 8% |
| Advanced | 250–450 ms | 80–150 ms | 3% |
| Expert | 150–300 ms | 50–100 ms | 1% |
| Superhuman | 40–100 ms | 20–50 ms | 0% |

Preset values are simulation inputs. Placement ranges describe a single-hand movement. The second hand overlaps that movement when enabled. Adaptive difficulty uses recent results against the selected profile and applies a timing adjustment at session start. The applied parameter snapshot is stored in the session.

## Training and analytics

- **Reaction Time** presents a pair after a seeded random wait.
- **Visual Scanning** offers adjacent and distant pairs, competing ranks, larger groups, and no-match boards.
- **Chain Recognition** seeds draw cards that can match visible singletons. New opportunities arise from actual covers.
- **Race Drill** puts the player and the selected opponent on the same pair.
- **Endurance** runs full games until the configured time limit. Statistics shows median response for each third.
- **Benchmark** repeats a fixed set of scenarios. Browser presentation frames can vary across devices and runs.

Statistics reports first eligible input from the browser reveal frame, input-to-placement delay, and onset-to-completion separately. Human first input is observable. Internal human recognition is inferred neither from the keyboard nor from pointer timing. Bot recognition is logged directly by the simulation. A covered opportunity counts as missed only if it remained available at least 650 ms and the player did not respond. Timed-out drill opportunities use the same minimum.

Replays record seeded board states, inputs, placements, decisions, and resets against a high-resolution active game clock. Replay controls include seeking, four speeds, and optional match and decision overlays. Export summary data as CSV or JSON, or export a session with its full event log. LocalStorage holds preferences and the recent statistics cache. IndexedDB retains the full session and replay history.

## Architecture and verification

- `src/engine` owns decks, piles, timestamps, opportunities, and legality. `src/bot` consumes only its public observation and action interface.
- `src/store` connects the pause-aware browser clock and Zustand snapshots. `src/input` handles keys and sound, and projected table hit regions handle pointer and touch input.
- `src/rendering` renders committed board snapshots with shared procedural card textures and geometry. The scheduler gates reveal timestamps to browser frames. Hardware display latency is outside the clock’s measurement.
- `src/training` builds reproducible boards and decks. `src/analytics` derives metrics from the event log and owns export, storage, and replay.

```sh
npm test
npm run simulate
```

Tests cover engine rules, contested inputs, stale targets, hidden-information isolation, reproducibility, metrics, and frame-clock session flows. The simulation runs 200 games for every ordered pair of different presets, alternating seats, and checks card conservation and completion throughout. Faster presets won all 3,000 games in the reference run. This establishes strict tier ordering in that sample. Human calibration and the 60 FPS target require hardware playtesting.
