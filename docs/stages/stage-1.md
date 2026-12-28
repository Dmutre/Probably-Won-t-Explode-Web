# Stage 1: test stand

Goal: an engine is assembled with clicks, starts, shows a graph and blows up with a clear cause. Weeks 1–3.

Relevant GDD sections: "Engine" (slots, blocks, formulas, test stand, failures) and "Stack and architecture". Story and tone for any player-facing line: `docs/story.md`.

Work through the tasks in order; each ends with `npm run check` passing. Tick the task in `docs/progress.md` when done.

## 1.1 Types and data

- `src/sim/types.ts`: ids as string literal unions (`BlockId`, `PistonsId`, `CamId`, `BoostId`, `CoolingId`, `PlugsId`, `FuelSystemId`, `ExhaustId`), `EngineBuild` (one id per slot), `Environment` (`airTempC`, `altitudeM`; constants in the demo, see GDD "After the demo"), `EngineStats`.
- `src/data/blocks.json`, `src/data/parts.json`: every number from `balance.py` (`BLOCKS`, `PISTONS`, `CAMS`, `BOOST`, `COOLING`), plus `fuel` compatibility (glow plugs and injection pump are diesel-only; carburettor and injector are petrol-only). Also put the model constants there (`7.96`, curve falloff `0.45`/`0.55`, `0.85` boost factor, reliability thresholds `0.7`/`0.8` and slopes `130`/`120`, diesel piston bonus `1.25`), so no balance numbers live in code.
- Each part has: `id`, `slot`, `nameKey`/`descKey` (i18n keys), `price` (placeholder, tuned in stage 3), slot-specific stats.
- A loader in `src/data/index.ts` that types the JSON. A test checks every `nameKey` exists in both `en` and `uk`.
- Ids are already fixed: see `docs/decisions.md`.

## 1.2 Engine simulation

Pure functions in `src/sim/engine.ts`. No React, Three.js, DOM, `Date`, `Math.random`.

- `engineStats(build, data, env) → EngineStats` with `massKg`, `peakTorqueNm`, `peakPowerKw`, `peakRpm`, `redlineRpm`, `bmep`, `load`, `heat`, `reliability`.
- `torqueAt(stats, rpm) → number` with the two-sided parabola from `balance.py`.
- Power is the maximum of `torque · n / 9549` sampled from 800 rpm in steps of 50, exactly as in `balance.py`, so the numbers match.
- `env` is accepted but has no effect in the demo.

## 1.3 Reference tests

`tests/sim/engine.test.ts`: for every entry in `tests/fixtures/balance.json` `engines`, compare stats and the torque curve with `toBeCloseTo` (2 decimals is fine). The vehicle part of the fixtures (`vehicles`, `checks`) is for stage 2; leave a `describe.todo` for it.

## 1.4 Spark plugs, fuel system, exhaust

Not in the reference model. Following pillar 5 (physics follows formulas), each part changes a physical quantity that already sits in the formulas, not a bonus. Proposal to start from, tune at the stand:

| Part | Physical effect | Starting number |
| --- | --- | --- |
| Worn plugs | Incomplete combustion lowers BMEP; misfire probability per cycle rises with rpm and load ("Change the spark plugs") | BMEP ×0.95 |
| New plugs / glow plugs | Full combustion | baseline |
| Carburettor | Baseline mixture | baseline |
| Injector | Better mixture: higher combustion efficiency (BMEP) and lower specific fuel consumption | BMEP ×1.04, consumption ×0.9 |
| Injection pump (diesel) | Baseline | baseline |
| Muffler | Exhaust back-pressure lowers volumetric efficiency; sound level in dB | baseline, quiet |
| Straight pipe | Less back-pressure | BMEP ×1.03, +10 dB |

Misfires must be deterministic (pillar: `src/sim` has no randomness): derive them from engine cycle count, not `Math.random`.

Add them to `balance.py` first (defaults keep all existing numbers and checks unchanged), regenerate fixtures, then implement. Record the decision in `docs/decisions.md`.

## 1.5 Stand simulation

Pure step function, time passed in: `stepStand(state, input, dtSeconds, stats) → state`.

- Input: throttle 0..1. Rpm moves toward a target between idle (~800) and redline with some inertia; going past redline is possible only with a rev-limiter-free build or via boost spike (decide and document).
- Engine temperature rises when output power exceeds the radiator's capacity, falls otherwise.
- Failure: when the engine is run hard and reliability is 0 (or temperature passes a limit), the stand fails with a cause: `overheat`, `overpressure`, `overrev`, `misfire`. The cause is the factor that contributed most (load vs heat vs rpm). Only the part that gave out breaks (radiator, pistons, pistons, plugs).
- Failures escalate: warning (gauge blinks, smoke) → power loss → part breaks. At the stand the escalation is fast; easing off the throttle during the warning recovers.
- Tests: a reliable build never fails at full throttle for 60 s; the GDD's big-turbo inline four with standard pistons fails with a named cause.

## 1.6 3D stand

`src/garage/`. Low-poly, flat colours from one palette (`src/ui/palette.ts`).

- Block built from one-cylinder sections (single = 1, inline4/diesel4 = 4 in a row, v8 = 2×4 in a V).
- Each slot is a socket mesh, highlighted when empty. Hover highlights, click zooms the camera to it.
- Part picker: 2–4 owned, compatible parts. Hover shows the exact difference ("+50 N·m, −37 reliability") computed by `engineStats` on the hypothetical build. Click installs with a short animation.
- Parts are bigger than life and colour-coded. Triangle budget: whole engine under 15k.

## 1.7 Running the engine

`src/ui/`. Throttle slider, start/stop, live gauges: rpm, torque, power, temperature, load. After a run, a torque and power graph over rpm; the previous build is drawn dashed. Plain SVG or canvas, no chart library needed.

## 1.8 Explosion

The failure from 1.5 drives a visual: steam/geyser (overheat), piston through the hood (overpressure), shaking and flying bolts (overrev), sneezing and backfire (misfire). Simple shapes. The hint text from the GDD failure table appears every time, plus an optional Grandpa Stepan line. Reset puts the engine back with the broken part removed.

## 1.9 Playtest

Deploy a build (GitHub Pages or itch.io), give it to 5–10 people, write the feedback into `docs/progress.md`. If building and blowing up engines isn't fun, change the mechanic before stage 2.
