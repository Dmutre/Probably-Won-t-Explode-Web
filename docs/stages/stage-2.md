# Stage 2: driving

Goal: the engine from the stand goes into a vehicle and drives around a test ground, and different engines, gearboxes, wheels and brakes feel different. Weeks 4–6.

The physics is already there and tested (`src/sim/vehicle.ts`, `src/sim/brakes.ts`, fixtures, quest thresholds). This stage puts it on wheels. Relevant GDD sections: "Vehicle", "Stack and architecture"; risk "Driving isn't fun": more arcade than realism in the controls, real formulas underneath.

Order: 2.1, then 2.3–2.6 (drive the buggy on the test ground as early as possible, since "driving isn't fun" is the GDD's top risk), then 2.2 (the vehicle garage), then 2.7. Each task ends with `npm run check` and, for anything visual, `npm run ui:check` plus a look at the screenshots.

## 2.1 Tyres and suspension data

- `src/data/vehicle.json`: tyres (`road`, `allTerrain`, `mud`) as a grip multiplier per surface; suspension (`city`, `offRoad`, `heavyDuty`) as clearance, spring stiffness and max load.
- Pure functions: effective grip = surface grip × tyre factor; overload check against suspension max load.
- Add tyres to `balance.py` first (defaults leave every existing number unchanged), regenerate fixtures, then the TypeScript.

## 2.2 Vehicle in the garage

- A second garage view next to the stand: the body with its six slots (engine, gearbox, running gear, wheels, tyres, brakes), picked with the same module list and picker as the engine.
- The four numbers from the GDD (top speed, 0–60, steepest climb, cargo) and "Details" (torque, wheel force, mass, stopping distance, brake temperature) from `vehiclePerformance`.
- As built (see `docs/decisions.md`): engine and car tabs, drive as its own slot, eight numbers without "Details", no cargo or overload warning yet.
- Warnings before driving out: engine too weak for 4×4, brakes too small for this speed and mass, suspension overloaded.

## 2.3 Driving simulation

- Rapier `DynamicRayCastVehicleController` for wheels, suspension and contact; our formulas for the forces.
- Engine rpm from wheel speed and the current gear; automatic gearbox that shifts up near peak power and down when rpm falls under the torque peak.
- Drive force from the stand's engine model through the gearbox (F = T·i·η/r), capped by traction; rolling resistance and drag from the surface under each wheel.
- The engine keeps running the stand simulation while driving (heat, stress, failures), so a car can overheat on a hill exactly like on the stand.
- Brakes heat from each stop (½·m·Δv²) and fade; the failure escalation from the GDD applies on the road.
- Pure parts in `src/sim/driving.ts` with tests; Rapier only in `src/world`.

## 2.4 Test ground

A small map next to the garage, every element answering a question from the GDD:

- Straight with speed boards at 60, 100 and 140 km/h (quest 5).
- Three ramps of 10%, 15% and 25% with the grade painted on them (quests 3, 4, 6).
- A soft-sand patch (2WD vs 4×4, tyres).
- A braking zone with cones and a lap loop, for brake heat (drum vs disc).
- A garage pad: drive onto it to open the garage and swap parts, then drive out again.

## 2.5 Controls, camera, HUD

- Keyboard (WASD/arrows, space = handbrake) and gamepad. Chase camera.
- HUD: speed, rpm, gear, coolant and brake temperature, warnings with the same hints as the stand.

## 2.6 Vehicle models

- Procedural low-poly buggy (and pickup), built like the engine: data-driven sizes, the engine visible through the hood, wheels sized by the wheel part.
- Triangle budget: vehicle under 5k (GDD), check the whole scene on a weak laptop.

## 2.8 Clutch and stalling

- A clutch on a held key between two flywheels (engine, car); it bites gradually and can be slipped.
- The engine stalls below its own rpm, says why, and restarts on the starter key or by rolling.
- Gears grind without the clutch. The automatic stays as the easy way.
- Tests for all four engines: dropped at idle they stall, revved first they drive off.

## 2.9 Engine heat and failures while driving

- The stand's temperature and stress run on the road; over-revving after a bad downshift counts.

## 2.7 Playtest

Let 5–10 people drive the test ground with two or three builds. Record in `docs/progress.md`: does the difference between a Rattler and an inline four, or drums and discs, come across without reading numbers?

**The stage is done when** the buggy drives the test ground, different builds feel different, and the garage numbers match what happens on the ramps and the straight.
