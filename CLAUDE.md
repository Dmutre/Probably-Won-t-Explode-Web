# Probably Won't Explode (working title)

A comedic low-poly 3D browser game, PC only. The player builds an engine, puts it into a vehicle and does a job that needs exactly that kind of vehicle.

## Where things are

Read only what the task needs.

- `docs/progress.md`: current stage and next step. Read at the start of every session
- `docs/stages/stage-<n>.md`: tasks and acceptance criteria for the current stage
- `docs/GDD.md`: mechanics, formulas, quests, stages
- `docs/story.md`: story, characters, tone. Read before writing any player-facing text
- `docs/decisions.md`: what was decided and why. Read before changing a mechanic or the stack
- `docs/assets.md`: third-party models and sounds with licences
- `docs/reference/balance.py`: the verified engine and vehicle model, the reference for `src/sim`
- `tests/fixtures/balance.json`: numbers generated from `balance.py`; never edit by hand

## Stack

TypeScript 7 strict, Biome (lint + format), React 19, React Three Fiber 9, drei 10, react-three-rapier 2, Zustand 5, Vite 8, Vitest 5, IndexedDB (`idb`). No server.

## Commands

- `npm run dev`: dev server
- `npm test`: unit tests (Vitest)
- `npm run typecheck`: type check
- `npm run build`: production build to `dist/`
- `npm run lint` / `npm run format`: Biome lint, and format with import sorting
- `npm run check`: lint, types, tests, build; run before finishing any task
- `npm run fixtures`: regenerate `tests/fixtures/balance.json` after changing `balance.py` (needs Python 3)
- `python docs/reference/balance.py`: print reference stats and quest checks
- In `npm run dev`, `window.careerStore` (washers, parts, finished jobs) and `window.jobStore` (the job in hand) are exposed too. `window.standStore` is the Zustand stand store: drive it from a headless browser to check the stand without clicking 3D sockets. While driving, `window.carBody.current` is the car's Rapier body (put it anywhere on the map) and `window.renderInfo` has the triangle count
- `tests/world/testDrive.ts` drives the real car physics in Rapier without a browser: use it to tune handling by numbers

## Rules

- Code style: follow the `code-style` skill (`.claude/skills/code-style/SKILL.md`). Physical quantities carry units in their names (`massKg`, `speedKmh`).
- `src/sim` is pure functions: no React, Three.js, DOM, time or randomness. Time comes in as an argument.
- Parts, bodies and quests live in `src/data/*.json`. No balance numbers in code.
- Every quest has a test: a build that passes and one that fails.
- Saves store the parts list, never computed stats. The format has a version number.
- Physics follows formulas (GDD pillar 5): every effect is a physical formula in SI units, and a part changes a physical parameter (mass, radius, friction, thermal mass, BMEP), never a made-up bonus. Every simplification is listed in `SIMPLIFICATIONS` in `balance.py`.
- A part goes in with one click. No screws, gaps or other fiddly mechanics.
- Every failure tells the player its cause.
- Player-facing text in English and Ukrainian, in `src/i18n/*.json`, never inline in components.
- All code, comments and docs are in English.
- Low-poly style: flat colours, one shared palette. Triangle budgets are in the GDD.
- Third-party files only under CC0 or a compatible licence, each recorded in `docs/assets.md`.
- A new idea outside the current stage goes to `docs/progress.md` under "Later", not into code.
- When the reference model changes: edit `balance.py`, run it, run `npm run fixtures`, commit both.

## Workflow

1. Read `docs/progress.md` and the current stage file. Work only on the current stage, task by task.
2. After changes run `npm run check`.
3. At the end update `docs/progress.md`. Record any new decision in `docs/decisions.md`.
