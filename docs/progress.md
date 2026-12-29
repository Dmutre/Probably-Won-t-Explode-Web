# Progress

**Current stage:** 3, first loop (`docs/stages/stage-3.md`). Stages 1 and 2 are built; their playtests (1.9, 2.7) are still open.
**Direction:** one old man, one car, a line of jobs with constant rewards: "Vision" in the GDD.
**Next step:** 3.4, a goal always in sight (the next part and how many washers are missing, something new every job or two), then 3.5, a village instead of the test ground. Also open: tune the clutch by hand (`vehicle.json` → `driving`); try the gamepad on real hardware. Playtest link: https://dmutre.github.io/Probably-Won-t-Explode-Web/

## Stage 1

Detailed tasks with acceptance criteria: `docs/stages/stage-1.md`.

- [x] 1.0 Project skeleton: Vite, TypeScript strict, React Three Fiber, Rapier, Zustand, Vitest, CI
- [x] 1.1 Types and data: 4 blocks and parts for the seven slots in `src/data`
- [x] 1.2 `src/sim`: torque, power, heat, load, reliability
- [x] 1.3 Tests: results match `tests/fixtures/balance.json`
- [x] 1.4 Spark plugs, fuel system, exhaust: pick numbers, add them to `balance.py` and `src/sim`
- [x] 1.5 Stand simulation: throttle, rpm, temperature over time, failure with a cause
- [x] 1.6 3D stand: block, highlighted sockets, camera zoom, part picker
- [x] 1.7 Running the engine: throttle slider, gauges, torque and power graph
- [x] 1.8 Explosion with a clear cause
- [ ] 1.9 Let 5–10 people play and record feedback

**The stage is done when** an engine is assembled with clicks, starts, shows a graph and blows up.

## Stage 2

- [x] 2.1 Tyres and suspension data (balance.py first; road/all-terrain/mud tyres per ground, city/off-road/heavy-duty suspension)
- [x] 2.3 Driving simulation (pure: automatic gearbox, wheel force capped by traction, braking with brake heat; top speed matches the garage number)
- [x] 2.4 Test ground (runway, 10/15/25% ramps, sand, mud, braking zone, garage pad)
- [x] 2.5 Controls, camera, HUD (keyboard; manual/automatic gearbox, orbit camera, tachometer, handbrake, gamepad)
- [x] 2.6 Vehicle models (buggy with panels, driver, working suspension and lights, and the stand's engine on board; pickup still to do)
- [x] Handling and looks pass: own tyre model, damped springs, bumpy terrain, scenery, sky, following shadows, dust, smoke, skid marks, road and tyre sounds (see `docs/decisions.md`)
- [x] 2.8 Clutch, stalling, starter, push-start, grinding gears, wheelspin that revs the engine, shudder at low revs
- [x] 2.9 Engine heat and failures while driving (the stand's model on the road, including over-revving after a bad downshift)
- [x] 2.2 Vehicle in the garage (gearbox, drive, suspension, wheels, tyres, brakes for the one car; pickup and cargo later)
- [ ] 2.7 Playtest

## Stage 3

- [x] Controls card at the start line
- [x] 3.1 Jobs: seven of them on the test ground, plus a long 25% hill
- [x] 3.2 Washers: buying, mending, the free garage
- [x] 3.3 Autosave (export and import still to do)
- [ ] 3.4 A goal always in sight
- [ ] 3.5 Village and road instead of the test ground
- [ ] 3.6 Playtest and prices

## Ready for stage 2 (done in stage 1)

- `src/sim/vehicle.ts` and `src/sim/brakes.ts`: top speed, 0–60, steepest climb, brake heat and stopping distance, matching every vehicle and brake fixture. Quest 1–6 thresholds are tests in `tests/quests.test.ts`.
- `src/data/vehicle.json`: bodies, gearboxes, drive, wheels, brakes, surfaces. Tyres and suspension came with 2.1.
- Next: a test level to try the stand and the vehicle numbers together.

## Known issues

- The job arrow points straight at the stop, also through the ramps.
- Prices and pay are first guesses: nobody has played the line from start to end at the real prices.
- The garage's 0–60 leaves out shift time: the pulling gearbox with 4×4 shows 3.2 s and drives 4.5 s, a road build 3.7 s and 4.0 s.
- Handling is tuned for the buggy with the inline four. Check the Rattler and the V8 in the playtest.
- The gamepad code is only tested for its stick curve, not with a real controller.
- The drive scene is about 125k triangles and 350–420 draw calls (budget 200k triangles); 146–199 fps at 1366×768 on Intel Iris Xe.

- Scene is 30–40k triangles (budget 200k); the engine alone is above its 15k budget estimate. Check on a weak laptop in stage 2.
- Turbo has no oil lines or wastegate.

- Models: fifth pass done (cast curves, realism fixes, detailed garage). Before that: fourth pass (gasket line, block ribs and core plugs, tall timing cover, thermostat housing, distributor with leads, port flanges, mechanical fuel pump, alternator fins, bellhousing bolts; radiator bolted to the engine front). Still missing: stickers, garage dressing.
- Part changes show their exact effect on every option, not only on hover.
- Moving parts to a bigger block keeps a small radiator (e.g. V8 with radiator S starts at reliability 0). Intended as a lesson, but check it in playtests.

## Open questions

- Spark plug, injector and exhaust numbers are first guesses (BMEP ×0.95 / ×1.04 / ×1.03); check they feel noticeable at the stand.
- Wheels and brakes (stage 2): brake heat while driving comes from actual speed changes in Rapier, not the fixed stop series in `balance.py`. Check both agree on the quest 5 race.
- Should the block be shown in cutaway so the pistons are visible? Default: no, revisit after playtests.

## Later

- Owner's wish: configure the gearbox itself (manual or automatic as a part, number of gears, ratios) and the suspension (height, stiffness)
- Owner's wish: different frames to put the engine in

- Model polish: stickers and labels, more garage props (Grandpa's notes on napkins, shelves)

- Block workshop
- Turbine engines
- Climate and long trips
- Drive that can be switched with a button on the road
- Deploy to GitHub Pages / itch.io
