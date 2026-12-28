# Progress

**Current stage:** 1, test stand. Engine and stand simulation done and tested; no 3D or UI yet.
**Next step:** task 1.6 in `docs/stages/stage-1.md` (3D stand).

## Stage 1

Detailed tasks with acceptance criteria: `docs/stages/stage-1.md`.

- [x] 1.0 Project skeleton: Vite, TypeScript strict, React Three Fiber, Rapier, Zustand, Vitest, CI
- [x] 1.1 Types and data: 4 blocks and parts for the seven slots in `src/data`
- [x] 1.2 `src/sim`: torque, power, heat, load, reliability
- [x] 1.3 Tests: results match `tests/fixtures/balance.json`
- [x] 1.4 Spark plugs, fuel system, exhaust: pick numbers, add them to `balance.py` and `src/sim`
- [x] 1.5 Stand simulation: throttle, rpm, temperature over time, failure with a cause
- [ ] 1.6 3D stand: block, highlighted sockets, camera zoom, part picker
- [ ] 1.7 Running the engine: throttle slider, gauges, torque and power graph
- [ ] 1.8 Explosion with a clear cause
- [ ] 1.9 Let 5–10 people play and record feedback

**The stage is done when** an engine is assembled with clicks, starts, shows a graph and blows up.

## Known issues

None.

## Open questions

- Spark plug, injector and exhaust numbers are first guesses (BMEP ×0.95 / ×1.04 / ×1.03); check they feel noticeable at the stand.
- Wheels and brakes (stage 2): brake heat while driving comes from actual speed changes in Rapier, not the fixed stop series in `balance.py`. Check both agree on the quest 5 race.
- Should the block be shown in cutaway so the pistons are visible? Default: no, revisit after playtests.

## Later

- Block workshop
- Turbine engines
- Climate and long trips
- Drive that can be switched with a button on the road
- Deploy to GitHub Pages / itch.io
