---
name: code-style
description: Code style for Probably Won't Explode. Use before writing or reviewing any TypeScript, React, JSON data or test code in this repo, and when asked to clean up, refactor or review code for readability.
---

# Code style

The goal is code a new reader understands on the first pass. Formatting is automatic; this file covers what a formatter can't.

## Tooling (run, don't argue)

- `npm run format`: Biome formats and organizes imports. Run it before finishing.
- `npm run lint`: Biome lint; must be clean. `npm run check` runs lint, types, tests and build.
- Format: 2 spaces, single quotes, no semicolons, trailing commas, 110 columns.
- Never disable a lint rule inline without a comment saying why.

## Naming

- Names say what a thing is in the game's own words: `peakTorqueNm`, `brakeTempC`, `installPart`, not `val`, `data2`, `handleStuff`.
- **Physical quantities carry their unit as a suffix**: `massKg`, `speedKmh`, `speedMs`, `torqueNm`, `powerKw`, `tempC`, `energyKj`, `distanceM`, `timeS`, `rpm`. Convert units in one named function (`kmhToMs`), never inline `/ 3.6` scattered around.
- Booleans read as questions: `isRunning`, `hasTurbo`, `canInstall`.
- Functions are verbs: `engineStats`, `stepStand`, `brakeHeat` for pure computations named after what they return; `installPart`, `saveGame` for actions.
- Types and components in PascalCase, everything else camelCase, constants that are true constants in UPPER_SNAKE only when module-level and never data.
- Part, block and body ids are the lowercase ids from `docs/decisions.md`; never invent synonyms.

## Structure

- One concept per file; a file over ~250 lines is a hint to split.
- `src/sim` is pure: input in, output out. No React, Three.js, DOM, `Date`, `Math.random`, no module state. Time and randomness come in as arguments.
- Keep formulas readable: one physical step per line, named intermediate values, and the formula from the GDD in a comment above the function when it isn't obvious.

  ```ts
  // E = ½·m·(v1² − v2²), all braking energy goes into the brakes (see SIMPLIFICATIONS)
  export function brakingEnergyKj(massKg: number, fromMs: number, toMs: number): number {
    const energyJ = 0.5 * massKg * (fromMs ** 2 - toMs ** 2)
    return energyJ / 1000
  }
  ```

- No magic numbers. Balance numbers live in `src/data/*.json`; physical constants (`G = 9.81`) in `src/sim/constants.ts` with units in the name or a comment.
- Prefer early returns over nested `if`. Prefer `switch` with exhaustive `never` checks over chains on string ids.
- Data shapes are `type`s with readonly fields; ids are string literal unions so a typo fails to compile.
- No `any`, no non-null `!`. Narrow with checks or fix the type.

## React and R3F

- Components render; logic lives in `src/sim` or in store actions. A component that computes physics is a bug.
- Per-frame work goes in `useFrame` and mutates refs, never React state.
- Zustand: select the smallest slice (`useStore((s) => s.money)`), never the whole store.
- Player-facing text only through `useT()` keys from `src/i18n`; add the key to both `en.json` and `uk.json`.
- Colours only from `src/ui/palette.ts`.

## Comments

- Comment **why**, not what. A comment that repeats the code gets deleted.
- Every simplification of real physics gets a one-line comment and an entry in `SIMPLIFICATIONS` in `balance.py`.
- No commented-out code, no TODO without a matching line in `docs/progress.md`.

## Tests

- Test names are sentences about the game: `it('drum brakes fail in the quest 5 race with the inline four')`.
- Sim tests compare against `tests/fixtures/balance.json`; never hard-code expected numbers that the fixtures already hold.
- One behaviour per test; arrange the build, act once, assert.

## Review checklist

Before finishing, check the diff for: units in names, no magic numbers, `src/sim` purity, text through i18n, a test for new behaviour, `npm run check` green.
