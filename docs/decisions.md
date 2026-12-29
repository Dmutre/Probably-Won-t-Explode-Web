# Decisions

Add new decisions at the top: what was decided, why, date. Never delete old ones; mark them as cancelled.

## 2026-12-30 (stage 3 begins: jobs, washers, saves)

- **Building goes on while the playtests of stages 1 and 2 stay open** (owner's decision: the driving feels good, carry on with the plan). Stage 3 follows the "Vision": a line of jobs, not the wider quest list.
- **Seven jobs on the test ground**, each finished one opens the next: milk, medicine, planks, antenna, goat, pump, race (`src/data/jobs.json`, rules in `src/quests/job.ts`). Every job has a test in Rapier with a car or driver that manages it and one that doesn't.
- **A stop on the way takes the run-up away.** Without it the Rattler flew up the hill and across the sand on momentum. Now the antenna needs low gears, a turbo or a bigger engine, and the pump needs 4×4.
- **Fragile cargo is physics:** friction holds it up to an acceleration, past that the sliding and the bumps add up as a speed change until it is spilled. The goat also panics above 60 km/h.
- **Pay:** the job, plus 20% each for quick, load in one piece and never stalling the manual (any stretch on the automatic loses that one). A repeat pays 40%.
- **Parts are bought with the same click that fits them;** the price is on the option. The new game starts with the Rattler, drum brakes and 40 washers. Prices of blocks and car parts are first guesses (`economy.json`).
- **A part broken on the road stays owned but broken**, mended for 30% of its price. The starting car's parts are mended for free, so nobody gets stuck. Breaking an engine on the stand stays free.
- **The free garage** makes every part free and pays no jobs; the player's own car comes back as it was. It keeps the stand a toy and makes playtests quick.
- **One autosave in IndexedDB**, version 1: washers, owned and broken parts, finished jobs, the build. Three slots and export wait.
- **The controls are a card at the start line**, with how to pull away first; it folds away once the car is moving and H brings it back.

## 2026-12-30 (the car in the garage)

- **The garage has two tabs, engine and car**, with the same part list on the left, options on the right and numbers below. The car is the very model that drives, standing on its springs at the height Rapier gives it (tested), with the stand's engine on board.
- **Six choices for the one car:** gearbox, drive, suspension, wheels, tyres, brakes. Gearbox and drive are separate slots, because they answer different questions. All parts are free until there is money.
- **Every part looks different on the car:** gearbox size and colour, orange driven shafts, spring colour and thickness, wheel size, tread, drums or discs with calipers. Hot brakes glow on the road.
- **Numbers are for a chosen ground** (asphalt, dirt, sand, mud); an option lists only what it changes. All eight numbers are in view, so there is no "Details" button. Cargo is left out until there is cargo.
- **Brakes are judged by ten hard stops from the car's own top speed** to 60 km/h, 12 s apart (`vehicle.json` → `brakeCheck`).
- **Warnings never block driving out:** brakes that fade or burn, 4×4 that makes a weak engine worse in sand, a car that can't move on this ground. The overloaded-suspension warning waits for cargo.
- **G on the pad opens the car tab.**

## 2026-12-30 (engine heat and failures on the road)

- **The stand and the road share one engine condition model** (`src/sim/engineHealth.ts`): temperature, stress per cause, lost power, the part that breaks.
- **On the road the radiator needs wind:** its rating holds from 72 km/h, below that cooling follows speed^0.6 down to a fan's 20%. So a radiator that is fine on the straight boils in a burnout.
- **Over-revving:** the limiter wears the pistons slowly (about 14 s); a downshift two gears too low at speed breaks them at once.
- **A broken engine stays broken** after a reset. The breakdown card says why and tows the car to the garage, where the broken part's slot is empty. Towing and parts are free until there is money.
- **New mechanics are played in a real browser with the GPU before they are called done**, with real key presses, not only tested.

## 2026-12-29 (clutch and stalling; narrower game)

- **The game is one old man and one car** (owner's decision): a line of speed, haul and careful jobs, a reward after each, one car that keeps getting better. Written down as "Vision" in the GDD; no quest or money code until the basic mechanics feel good.
- **The clutch is a real one** (`src/sim/clutch.ts`): engine and car are two flywheels, I_car = m·r²/(i²·η), joined by friction that slips past 1.8× peak torque. Stalling, engine braking, the kick of a bad downshift and push-starting all follow from it; none is scripted. ~~Clutch in it is locked to the wheels~~ and ~~never stalling, held at idle~~ are cancelled.
- **Hold Shift (or C) for the clutch, E/Q for gears, F for the starter.** Ctrl no longer shifts down: Ctrl+W closes the browser tab. The pedal goes down at once and comes up in half a second; tapping it slips the clutch. A gear without the clutch grinds and stays out, unless the revs match.
- **An engine dies below its own `stallRpm`** (`blocks.json`): Rattler 520, inline four 450, V8 380, diesel 330. The game says why: too little gas, stopped in gear, or too high a gear.
- **Wheelspin lets the engine rev up.** What the tyres can't hold no longer disappears; it spins the crank to the limiter, which cuts the spark for 0.07 s at a time.
- **The automatic (M) never stalls**: it works the same clutch itself, starts the engine itself and has traction control. The manual has neither, on purpose.
- **The car starts in neutral**, and so it does when M switches to the manual at a stop.

## 2026-12-29 (stage 2: handling and looks)

- **Tyre forces are ours, Rapier only does springs and contact.** `src/sim/handling.ts` computes each wheel's cornering force from its slip angle (Pacejka curve per ground), shares grip between pulling, braking and cornering, and `src/world/vehiclePhysics.ts` pushes the body at the contact points. Weight transfer, body roll and slides follow from that. ~~Tyre friction for Rapier is grip × 1.6~~ and ~~steering lock halves at 60 km/h~~ are cancelled.
- **Named arcade allowances** (all in `vehicle.json` → `handling`): cornering grip ×1.25; a tyre keeps 65% of its cornering grip while pulling or braking; caster countersteers a slide; the driver eases the wheel as a slide deepens, so holding a key drifts instead of spinning; angular damping 1.2/s. Rear tyres grip 10% more because they are wider. The steering lock is the tightest turn the tyres can hold at that speed.
- **Space is a real handbrake**: it locks the rear wheels only. It used to be a second brake pedal, and on the automatic it selected reverse at a standstill.
- **Spring damping comes from the stiffness** (35% of critical in, 55% out); Rapier's default was about 18% and the car kept bouncing.
- **Handling limits are tests** (`tests/world/vehicleHandling.test.ts`): the real car in Rapier must not spin at full lock, must recover from the handbrake, brake straight, and match the garage's 0–60 and stopping distance.
- **The ground off the runway is not flat**: bumps, dunes, ruts and hills round the edge, one mesh for eyes and wheels. The runway, ramps and garage pad stay flat so the garage numbers can be checked there.
- **No textures, HDR files or post-processing for looks**: a painted sky dome, reflections rendered once from a tiny painted room (metal was almost black without it), one sun whose shadow box follows the car, instanced scenery. The only canvas textures are the numbers on road signs.
- **The camera follows the drawn car, not the physics body**, with a smoothed heading; the view widens and backs off with speed.
- **Gamepad in the standard layout**: left stick, triggers, A handbrake, bumpers shift, Y reset. Sticks have a dead zone and a softer centre.

## 2026-12-29 (stage 2: driving feel)

- **Manual gearbox by default, automatic on M.** E/Shift up, Q/Ctrl down through R, N, 1…n; reverse only goes in below 1 m/s. The brake key never selects reverse on the manual box (it used to, which trapped players in R). The automatic keeps "hold brake at a stop to reverse", and the throttle at a stop always returns to first.
- **The engine has its own rpm.** Clutch out (neutral, or 0.22 s per shift) it spins on its inertia, I·dω/dt = T − T_friction − T_pumping, and bounces off the limiter; clutch in it is locked to the wheels; pulling away in first or reverse the clutch slips at a throttle-dependent launch rpm. In a higher gear a slow car lugs. Off the throttle in gear the stand's pumping and friction drag brake the car.
- **Driving sound is recorded, the stand's is synthesized.** Two CC0 running-engine loops crossfade with rpm; pitch follows the firing frequency with a 0.7 exponent so the top doesn't whine; quieter than the stand voice. The player liked the stand's synthesized voice, so it stays there.
- **The chase camera orbits**: drag to swing round, wheel to zoom, double-click to reset; it eases back behind the car 2.5 s after letting go while moving.

## 2026-12-29 (stage 2: driving)

- **Drive first, vehicle garage second.** Stage 2 runs 2.1, 2.3–2.6, then 2.2, so driving feel is tested early (the GDD's top risk).
- **Rapier for wheels and contact, our formulas for every force.** Each physics step runs `stepDrivetrain` (engine rpm from the wheels, automatic gearbox, F = T·i·η/r capped by tyre traction, braking with brake heat) and hands the forces to Rapier's ray-cast vehicle; rolling resistance and drag are applied to the chassis. Rapier's forward axis is set to z (its default is x).
- **Arcade allowances, named:** tyre friction for Rapier is grip × 1.6 so the car stays controllable; steering lock halves at 60 km/h; reverse is held to 15 km/h.
- **The automatic gearbox always shifts before the rev limiter** (at most 97% of the redline), because with old pistons peak power sits at the redline.
- **The test ground is data** (`src/data/testGround.json`); the surface under a point comes from `surfaceAt(x, z)`, per wheel.
- **One engine telemetry object** (`engineTelemetry`) is written by the stand or the drivetrain and read by the engine model and its sound, so the buggy's on-board engine animates and sounds right.
- **The drive scene is lazy-loaded**, so the garage does not download Rapier.

## 2026-12-29 (per-engine sound, routed wiring)

- **Every engine type has its own start sound** (`src/data/sound.json`): a light or heavy CC0 recording played at its own speed and brightness. ~~Per-type running sound (harmonics, V8 burble, diesel knock)~~ was tried and reverted on 2026-12-29: the owner preferred the earlier running sound (sawtooth plus a square an octave below, lowpass opening with the throttle); engine types still differ in pitch through the firing frequency.
- **Every hose, pipe and wire follows a route in `src/garage/routes.ts`**, and `tests/garage/routes.test.ts` checks for every block and radiator that none passes through the engine's solid parts (`src/garage/solids.ts`). Models draw exactly these routes. A new pipe gets a route and is added to the test.
- **Routing follows real engines:** V8 plug leads climb over the valve covers to the distributor at the back of the valley; radiator hoses cross the fan plane outside the blades; the lower hose enters a pump inlet on the timing cover; diesel injection lines rise at the front and run as a bundle along the head; the inline turbo's charge pipe runs low across the back; V8 collectors pass under the flywheel housing; the V8 turbo sits far enough back to clear it.

## 2026-12-29 (starter recording, coast-down)

- **The starter is a real recording** (CC0, looneybits, OpenGameArt; see `docs/assets.md`), replacing the synthesized starter that did not sound real. The cranking section loops while the starter turns (slower for one cylinder, faster for eight); when the engine catches, the recording plays on from its catch and the synthesized engine voice takes over. GDD allows ready free assets for sounds other than the engine itself.
- **Switching off coasts the engine down.** I·dω/dt = −(engine braking 10 N·m per litre + friction + dyno); the last compression stroke stops it below 60 rpm. Pulleys, fan, pistons and the engine sound wind down with it.

## 2026-12-28 (starting)

- **Starting is physical.** The engine catches at starter speed and revs up on its own torque; for 1.2 s after catching the idle governor targets 1.5× idle (a fast idle, like a choke), then normal idle. Replaces the instant jump to 1.5× idle.
- **Starter sound:** solenoid clack in and out, motor whine through the reduction gear, brush hiss, pitch sag and groan on every compression stroke, battery sag over long cranking, a cough when it catches. In `src/audio/starterSound.ts`; shared one-shots in `src/audio/sfx.ts`.

## 2026-12-28 (realism pass)

- **Engines follow real layouts.** The inline engines are overhead-cam (camshaft in the head, plugs down the middle of the head); the V8 is a classic pushrod engine (one camshaft in the block valley, plugs in the outer side of each head, distributor at the back of the valley).
- **Ignition matches the cylinder count.** Multi-cylinder petrol engines have a distributor and coil; the single-cylinder Rattler has only a coil wired straight to its one plug; diesels have glow plugs and no spark at all.
- **The mechanical fuel pump only comes with the carburettor**; injection uses an electric pump in the tank (not modelled).
- **Known liberties:** on a real test stand the radiator sits on its own frame (here it is bolted to the engine front, as asked); the turbo has no oil lines or wastegate yet.
- **Cast parts are extruded profiles** (`src/garage/models/castings.ts`): bulging crankcase, tapered oil pan, domed valve covers, a timing cover wrapping the pulleys, and cylinder water jackets bulging from the block.
- **The garage is closed by inward-facing planes** on the front and right, so an orbiting camera outside the room still sees in.

## 2026-12-28 (module list, internals, starter)

- **One sidebar instead of separate panels:** title and sound/language, block choice, the list of engine modules (colour dot, slot, installed part) and two view modes. Clicking a module flies the camera there and opens the picker, so hidden parts like the pistons are always reachable.
- **See-through mode shows real kinematics:** pistons ride a slider-crank (y = r·cos θ + √(L² − (r·sin θ)²)), the crank has webs and pins with real phasing (flat 0/180/180/0 for the four, cross-plane for the V8), the camshaft turns at half crank speed.
- **Exploded view** pulls every module away from the block along its own direction.
- **~~The engine flares to 1.5× idle when it catches~~** (replaced, see the starting entry below), then settles. The starter sound dips on every compression stroke (starter rpm/60 × cylinders/2 a second).

## 2026-12-28 (stand mechanics, vehicle sim)

- **Starting cranks first.** 0.8 s on the starter; worn plugs ×3, diesels ×1.8.
- **Fuel and noise are physical.** Fuel flow = indicated power × BSFC (petrol 280 g/kWh, diesel 230 g/kWh) ÷ density. Noise = 72 dB at 1 kW + 10·log10(power) + exhaust extra (straight pipe +10 dB).
- **Engine sound is synthesized** with Web Audio from the firing frequency (rpm/60 × cylinders/2); a louder exhaust is also brighter. Audio unlocks on the first click; there is a mute button.
- **balance.py uses the exact 60/(2π)** instead of the rounded 9.549 for rpm from wheel speed; every check still passes.
- **Surfaces are named data** (`asphalt`, `flatDirt`, `brokenRoad`, `steepDirt`, `softSand`), each a rolling resistance and a grip.
- **Escape closes the part picker.**

## 2026-12-28 (engine models, second pass)

- **Engine models are procedural, built in code from the block's parameters** (`src/garage/layout.ts`): banks of cylinders, head and valve cover per bank, manifolds as tubes from each port. A block-workshop block will get a model for free.
- **The valve cover belongs to the camshaft slot and shows it by colour** (blue low-end, purple all-round, red ribbed sport). Pistons are inside the block: selecting or hovering the pistons slot turns the block see-through and shows them moving.
- **Moving parts follow the simulation at 12% of real speed** (pulleys, fan, pistons); exhaust pipes glow from a third of peak power. Real rpm would just strobe.
- **GitHub Pages deploys every push to main** (`.github/workflows/pages.yml`) so playtesters only need a link.

## 2026-12-28 (stage 1: stand UI)

- **No `backdrop-filter` on panels.** Blur over the WebGL canvas made frames extremely slow under software rendering and would hurt weak laptops; panels are near-opaque instead.
- **After an explosion the broken part's slot is emptied** and its picker opens; the stand resets for free.
- **Dev builds expose `window.standStore`** so scripts and agents can drive the stand (headless screenshots, quick checks) without clicking 3D sockets. Not present in production builds.
- **Biome's DOM a11y rules are off for `src/garage`**: React Three Fiber meshes are not DOM elements.
- **CSS colours come from `palette.ts`** as CSS variables set in `main.tsx`.

## 2026-12-28 (stage 1: engine simulation)

- **Ids for the remaining engine slots.** Plugs: `sparkWorn`, `sparkNew`, `glowWorn`, `glowNew`. Fuel system: `carburettor`, `injector`, `injectionPump`. Exhaust: `muffler`, `straightPipe`. A part's `fuels` list says which blocks take it (absent = any).
- **Model constants live in `src/data/model.json`**, physical constants (7.96 N·m per bar·L, 9549) in `src/sim/constants.ts` with their derivation.
- **Plugs, fuel system and exhaust scale BMEP.** Worn plugs ×0.95, injector ×1.04 (consumption ×0.9), straight pipe ×1.03 (+10 dB). They are physical efficiencies, not bonuses, and are in `balance.py` too. Fuel consumption is stored but not used until fuel exists in stage 3.
- **Stand physics.** Rpm from I·dω/dt = T_engine − T_dyno − T_friction; the dyno is a water brake (∝ ω²) sized so full throttle settles at peak-power rpm; coolant warms from combustion heat and cools by Newton's law (radiator sheds its rated kW at 110 °C, warning at 110 °C, boils at 125 °C); thermal cycle 10× faster. The torque cut at the redline is the rev limiter, so overrev means bouncing off it with the dyno unloaded.
- **Stand failures escalate through stress meters (0–1).** Warning at 0.3, power loss at 0.6 (torque ×0.8, heat unchanged), broken part at 1. Easing off lets stress recover. Overheat uses coolant temperature directly. Misfires are counted from combustion cycles, so they stay deterministic.
- **Placeholder prices** in `parts.json`; tuned in stage 3.

## 2026-12-28 (wheels, brakes, physics)

- **Pillar 5: physics follows formulas.** Every behaviour is a physical formula in real units; parts change physical parameters, never bonuses. So the player can always be told why something happened, and the sim stays portable to another engine.
- **Wheels and brakes are vehicle slots.** A vehicle now has six slots: engine, gearbox, running gear, wheels, tyres, brakes. Wheels set radius, mass and clearance; brakes set friction, thermal mass, fade and failure temperatures. Ids: wheels `small`, `std`, `large`; brakes `drum`, `disc`, `sport`.
- **Brakes are modelled by energy and heat.** Each stop puts ½·m·(v₁² − v₂²) into the brakes; they cool by Newton's law of cooling. Fast or heavy vehicles need better brakes; drums burn in the quest 5 race with the inline four, discs burn with a V8. Numbers are in `balance.py` and the GDD "Brakes" section.
- **Biome for lint and format, not ESLint + Prettier.** typescript-eslint does not support TypeScript 7 yet; Biome has no TypeScript peer dependency and does both jobs. Markdown and YAML are excluded so doc tables stay hand-formatted.
- **The GDD doc on claude.ai is translated to English** and mirrors `docs/GDD.md`; the repo file stays the source of truth.

## 2026-12-28 (project setup)

- **All docs and code are in English.** The design was drafted in Ukrainian; it was translated during setup. Player-facing text stays bilingual (en, uk) in `src/i18n`.
- **`balance.py` exports JSON fixtures.** `npm run fixtures` writes `tests/fixtures/balance.json`; Vitest compares `src/sim` against it, so tests don't need Python. Regenerate the fixtures and commit them whenever the reference model changes.
- **GDD tables now name every part they assume.** Several tables gave numbers without saying which pistons, radiator or gearbox were installed, so they didn't match the model. Fixed: the big-turbo example uses standard pistons and radiator M (142 kW; with old pistons it would be 121 kW), the empty truck uses a low gearbox (44 km/h and 6%; with a road gearbox it would be 40 km/h and 1.5%), 4×4 buggy 0–60 is 13.9 s, and a 4×4 buggy with the Rattler doesn't move in sand.
- **TypeScript 7, Vite 8, Vitest 5.** The current versions at setup; React 19 and Fiber 9 are required by react-three-rapier 2.
- **Hovering a part shows exact numbers** ("+50 N·m, −37 reliability"), as the GDD already describes. This closes the open question "exact numbers or just arrows".
- **Part ids follow `balance.py`.** Blocks: `single`, `inline4`, `diesel4`, `v8`. Pistons: `old`, `std`, `forged`. Cams: `low`, `uni`, `sport`. Boost: `none`, `small`, `big`. Cooling: `S`, `M`, `L`. Gearboxes: `road`, `short`, `low`. Bodies: `buggy`, `pickup`, `truck`.

## 2026-12-28 (design)

- **The garage works as a menu.** The player sees the stand or the vehicle straight away and doesn't walk around.
- **You don't leave the vehicle in the world.** Parts are picked up by driving up to them. This may be revisited later.
- **Parts don't wear out over time.** They break only from overload or overheating.
- **PC only.** Keyboard and mouse or a gamepad.
- **The setting is a fictional country.** Working name Boltovia.
- **The demo is a browser game.** Easy to share as a link, and the stack is familiar. The full game may move to another engine.
- **4 ready-made engine blocks.** The block workshop comes after the demo. A block is described by parameters from the start, and its model is built from sections.
- **Drive and suspension are one "running gear" unit.** 4×4: +100 kg and efficiency 0.80 instead of 0.88, so it hurts a weak engine.
- **Stats are not saved.** They are computed from the parts list, so balance changes never break saves.
- **Grandpa's bender stays backstory.** We joke about the consequences, not about drinking.
- **Driving uses Rapier and our own formulas.** We don't take the ready `car.js` from the Mint plugin because it ignores engine torque.
