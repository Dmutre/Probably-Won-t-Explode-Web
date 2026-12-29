# Probably Won't Explode: GDD

2026-12-28 · Dmytro Lesko

## The game in short

The player builds an engine, puts it into a vehicle and does a job that needs exactly that kind of vehicle. Good vehicles are kept in the garage and reused for later jobs. It is a comedic low-poly 3D browser game with a small open world. "Probably Won't Explode" is a working title and has not been checked for name collisions.

**Pillars**

1. **The engine comes first.** Every part noticeably changes how the vehicle behaves.
2. **One click per part.** No screws, no gaps. Click the spark plug socket and the plugs that fit go in.
3. **Failure is funny and clear.** The engine blows up in a fun way, and the game immediately says what gave out.
4. **There is no best build.** A V8 wins the race, but for a water pump it is expensive and pointless.
5. **Physics follows formulas.** Every behaviour comes from a physical formula in real units: torque, power, heat, traction, drag, braking, energy. A part changes a physical parameter (mass, radius, friction, thermal capacity), never a made-up "+10% speed" bonus. Simplifications are allowed, but each one is named in `docs/reference/balance.py`. If the player asks "why?", the answer is a formula the game can show.

## Vision (2026-12-29): one old man, one car

This narrows the game. **Where a later section disagrees with this one, this one wins**; those sections stay as a store of ideas and numbers. It is a direction, not a task list: basic mechanics come first and have to feel good on their own.

An old mechanic lives in a village. He builds one car with his own hands, takes jobs with it and keeps making it better.

**The loop, 5–10 minutes:** take a job → drive it → get paid → bolt on something better → feel the difference on the next job.

- **One car, never replaced.** It starts as a wheezing Rattler buggy and grows part by part: engine, gearbox, brakes, tyres, later a bigger body. No fleet to manage.
- **A straight line of jobs.** Each finished job opens the next. Finished ones can be repeated for less money, so nobody gets stuck without cash.
- **Three kinds of job**, each asking something else of the car and the driver:

| Kind | Example | Tests |
| --- | --- | --- |
| Speed | Get the medicine to town before the clinic closes; beat Max | Power, gears, brakes |
| Haul | Milk, planks, an antenna up the hill | Pulling force, low gears, grip |
| Careful | A nervous goat, a crate of eggs | Smooth clutch, no stalls, gentle braking |

- **A reward after every job, and a goal always in sight:**
  - Washers for the job, plus named bonuses for driving well: on time, nothing broken, never stalled, clean shifts.
  - Every job or two something new opens: a part, a job, a place, a piece of Grandpa's story.
  - The garage shows the next part and how much is still missing for it.
  - The car itself is the progress: new parts are visible and audible, and the old hill that stalled the Rattler becomes easy.
- **Rewards are earned by driving.** No daily streaks, countdowns to come back or random boxes.

Set aside until this works: saved fleets and blueprints, the junkyard lottery, part wear, fuel, the truck, the swamp and the seamless three-zone world.

**Demo scope** (the original, wider plan)

| In | Not in, maybe later |
| --- | --- |
| 4 engine blocks, 8 part slots (block + 7) | Turbine engines, V6, rotary |
| 3 bodies: buggy, pickup, truck; 6 vehicle slots including wheels and brakes | Boats, planes, custom body from scratch |
| 1 map of about 1 × 1 km, 3 zones | Large world, climate, long trips |
| 8 quests and short side jobs | Long campaign, voice acting |
| Progress and vehicles saved in the browser | Accounts, multiplayer |

## Game loop

One loop should take 10–15 minutes.

1. **Order.** A client says what they need in plain words: "grain, two tonnes, uphill road".
2. **Parts.** The player buys them or digs them out of the junkyard.
3. **Assembly.** The engine sits on a test stand; parts go in with a click.
4. **Test.** The stand shows the curve, temperature and reliability. You can blow everything up here without losing a vehicle.
5. **Vehicle.** Engine, gearbox, running gear, wheels, tyres and brakes go into a body. Or the player takes a ready vehicle from the garage.
6. **Drive out.** The player drives through the world, does the job and finds parts along the way.
7. **Reward.** Money, reputation and access to new parts. Then a new order.

If the vehicle fails, the player returns to the garage and swaps one or two parts. A tow truck brings a stuck vehicle back for free, so the game cannot soft-lock.

## Engine

An engine is a block plus seven slots. The block decides the fuel: petrol or diesel.

### What assembly looks like

- The block stands on the test stand; empty sockets are highlighted.
- Clicking a socket zooms the camera in and shows 2–4 parts the player owns.
- Hovering shows the exact difference: "+50 N·m, −37 reliability".
- Clicking installs the part with a short animation. Incompatible parts are not shown.

### Slots

| Slot | Options | Affects |
| --- | --- | --- |
| Block | 4 blocks, table below | Displacement, fuel, mass |
| Pistons | Old, standard, forged | How much pressure and rpm it survives |
| Camshaft | Low-end, all-round, sport | Where peak torque sits: low or high rpm |
| Spark plugs | Worn, new. Diesels use glow plugs | Starting, misfires |
| Fuel system | Carburettor or injector; diesels use an injection pump | Torque, consumption |
| Boost | None, small turbo, big turbo | Lots of torque, more heat and load |
| Exhaust | Muffler, straight pipe | A little power, loudness |
| Cooling | Radiator S, M, L | How much power the engine holds without overheating |

### Blocks

| Block | Displacement | Fuel | Mass | Torque | Power | Character |
| --- | --- | --- | --- | --- | --- | --- |
| Rattler, 1 cylinder | 0.5 L | Petrol | 45 kg | 34 N·m | 14 kW (18 hp) | Starter engine, nearly immortal |
| Inline four | 1.6 L | Petrol | 115 kg | 121 N·m | 62 kW (85 hp) | All-rounder |
| Diesel four | 2.2 L | Diesel | 190 kg | 140 N·m | 38 kW (52 hp) | Pulls from low rpm, slow |
| V8 | 5.0 L | Petrol | 250 kg | 378 N·m | 184 kW (251 hp) | Heavy, hot, thirsty |

Numbers are computed with the formulas below for standard parts without boost. The Rattler has old pistons and an S radiator; the V8 has an L radiator.

### The block as the foundation

The player picks the block first and fits everything else around it. The block sets the number and layout of cylinders, displacement, fuel, mass and compatible parts.

The demo has 4 ready-made blocks. After the demo comes the **block workshop**: the player sets cylinders, layout, displacement and fuel, and the game builds the block.

To make that easy to add, a block is a set of parameters from day one, and its 3D model is assembled from identical one-cylinder sections.

### Formulas

Torque depends on displacement and brake mean effective pressure (BMEP, in bar):

```latex
T_{max} = 7.96 \cdot BMEP \cdot V
```

Power in kilowatts comes from torque and rpm:

```latex
P = \frac{T \cdot n}{9549}
```

Balance references: [typical BMEP](https://calculator.academy/bmep-calculator/) of old naturally aspirated engines is 8.5–10.5 bar, turbo petrol 12–17 bar, turbo diesel 14–20 bar. In the game, naturally aspirated blocks have 8–9.5 bar.

- **Curve:** torque peaks at its own rpm and falls off both ways. The camshaft shifts that peak.
- **Load:** pressure divided by the piston limit. Old pistons hold 11 bar, standard 15, forged 22. Diesels get 25% more.
- **Heat:** power divided by the radiator limit. S holds 45 kW, M 100, L 200.
- **Reliability, 0–100:** drops when load is above 70% or heat above 80%.

The exact model, including the curve shape, rpm limits and turbo peak shift, is `docs/reference/balance.py`.

### Example: one inline four, three fates

| Build | Torque | Power | Reliability |
| --- | --- | --- | --- |
| Standard, no turbo | 121 N·m | 62 kW | 100 |
| + small turbo | 172 N·m | 89 kW | 63 |
| + big turbo and sport cam, standard pistons, radiator M | 217 N·m | 142 kW | 0, blows up on the stand |
| Same, but forged pistons and radiator L | 217 N·m | 163 kW | 88 |

A turbo gives power, but the rest of the engine has to be brought up to it. The whole mechanic rests on this.

### Test stand

- The engine runs without a vehicle; the throttle is a slider.
- Live readouts: rpm, torque, power, temperature and load.
- After a run, the graph stays. The previous build is shown dashed for comparison.
- Testing is free. After an explosion, only the part that gave out is broken.

### Failures

| Cause | What the player sees | Hint |
| --- | --- | --- |
| Overheating | Steam, then a geyser from the radiator | "Radiator too small" |
| Too much pressure | A piston flies out through the hood | "These pistons can't take that boost" |
| Too many rpm | The engine shakes, bolts fly off | "These pistons aren't made for those rpm" |
| Old spark plugs | Sneezes and backfires | "Change the spark plugs" |
| Overheated brakes (on the road) | Brakes glow red, smoke, the pedal goes soft | "Brakes too weak for this speed and mass" |

**How it works on the road.** Careful driving never harms parts, no matter how far the vehicle goes. If the engine overheats or is overloaded, the game escalates gradually:

1. A gauge blinks and smoke appears. Easing off the throttle is enough to recover.
2. The engine loses some power.
3. One part breaks, the one that gave out. In the garage it can be repaired for part of its price or replaced.

## Vehicle

A vehicle has six slots: engine, gearbox, running gear, wheels, tyres, brakes. In the running gear the player picks suspension and drive. Each goes in with one click.

### Bodies

| Body | Mass without engine | Cargo | Used for |
| --- | --- | --- | --- |
| Buggy | 450 kg | 100 kg | Races, scouting |
| Pickup | 1300 kg | 800 kg | Hills, sand, deliveries |
| Truck | 2600 kg | 3000 kg | Heavy cargo, towing |

### Other parts

| Slot | Options | Effect |
| --- | --- | --- |
| Gearbox | Road, short, low (pulling) | Speed or force at the wheels |
| Running gear: drive | 2WD, 4×4 | Traction versus mass, losses and price |
| Running gear: suspension | City, off-road, heavy-duty | Ground clearance, stability, max load |
| Wheels | Small, standard, large | Wheel radius, mass, ground clearance |
| Tyres | Road, all-terrain, mud | Grip on asphalt, dirt, sand |
| Brakes | Drum, disc, sport (ventilated) | Stopping force and how much heat they take |

### 2WD or 4×4

4×4 grips with all wheels but needs a stronger engine. It adds 100 kg, loses more power in the drivetrain (80% reaches the wheels instead of 88%), costs more and burns more fuel.

| Vehicle | 2WD | 4×4 |
| --- | --- | --- |
| Buggy with Rattler, asphalt, 0–60 km/h | 10.1 s | 13.9 s |
| Buggy with Rattler, soft sand | Barely moves, 2% climb | Does not move |
| Pickup with inline four and low gearbox, sand | Spins, 2% climb | 20% climb |
| Truck with diesel and low gearbox, 2 t grain, broken road | 14% climb | 12% climb |

With a weak engine, 4×4 only hurts: there is not enough power even for its own mass and the sand's resistance. With a stronger one it opens new places.

| Zone | Better | Why |
| --- | --- | --- |
| Town | 2WD | Enough grip, the vehicle is lighter and cheaper |
| Village, dry road | 2WD | 4×4 is only needed on steep climbs |
| Village, mud | 4×4 | Two wheels spin |
| Desert | 4×4 + low gearbox | Without them you can't get into the dunes |

In the garage you can see which wheels are driven: they are highlighted, with a shaft running to them from the engine. If the engine is too weak for 4×4, the game warns before you drive out. Drive that can be switched with a button on the road is postponed.

### Why a weak engine can't pull a big vehicle

The engine has torque in N·m. The gearbox multiplies it, and the wheel turns it into force in newtons:

```latex
F = \frac{T \cdot i \cdot 0.88}{r}
```

Here i is the total gear ratio, r the wheel radius, and 0.88 accounts for losses (0.80 for 4×4). Working against the vehicle are [rolling resistance, grade](https://web.mae.ufl.edu/designlab/motors/EML2322L%20Drive%20Wheel%20Motor%20Torque%20Calculations.pdf) and air drag. If the force is below the resistance, the vehicle stands still. If the force is above grip, the wheels spin.

| Surface | Rolling resistance coefficient in game |
| --- | --- |
| Asphalt | 0.015 |
| Flat dirt | 0.025 |
| Broken road | 0.037 |
| Soft sand | 0.15–0.20 |

### Wheels

The wheel radius sits right in the wheel force formula above: a bigger wheel turns the same torque into less force and needs fewer rpm for the same speed. It works like a slightly taller gear.

| Wheels | Radius | Mass (all four) | Clearance | Effect |
| --- | --- | --- | --- | --- |
| Small | ×0.85 | −20 kg | ×0.85 | More force, lower top speed, scrapes on rough ground |
| Standard | ×1.0 | 0 | ×1.0 | Baseline, the body's own radius |
| Large | ×1.2 | +40 kg | ×1.25 | Less force, clears rocks and ruts |

Example: a diesel truck with 2 t of grain on a broken road climbs 17% on small wheels, 14% on standard and 11% on large ones. Large wheels fail quest 4 unless the engine is stronger. Clearance becomes a route requirement in stage 4 (ruts, rocks, dune crests).

### Brakes

Stopping turns the vehicle's kinetic energy into heat in the brakes:

```latex
E = rac{1}{2} m (v_1^2 - v_2^2)
```

The brakes heat up by ΔT = E / C, where C is their thermal mass, and cool between stops by Newton's law of cooling:

```latex
T(t) = T_{amb} + (T - T_{amb}) \cdot e^{-h t / C}
```

Stopping distance is d = v² / (2a), where deceleration a = g · min(tyre grip, brake friction). Above their fade temperature the brakes lose friction (down to 40% at the failure temperature), so the vehicle stops longer.

| Brakes | Thermal mass | Fade from | Fails at | Cooling | Friction |
| --- | --- | --- | --- | --- | --- |
| Drum | 7.4 kJ/K | 300 °C | 450 °C | 0.05 kW/K | 0.7 |
| Disc | 9.2 kJ/K | 450 °C | 650 °C | 0.10 kW/K | 0.9 |
| Sport, ventilated | 11 kJ/K | 600 °C | 800 °C | 0.18 kW/K | 1.1 |

Energy grows with the square of speed, so a fast vehicle needs much better brakes. A heavy one does too, because energy grows linearly with mass.

| Vehicle, scenario | Drum | Disc | Sport |
| --- | --- | --- | --- |
| Rattler buggy, 10 stops 90→40 km/h every 12 s | 140 °C, fine | 100 °C | 74 °C |
| Inline four buggy, race: 10 stops 160→60 km/h every 12 s | 482 °C, **fail** | 331 °C, fine | 230 °C |
| V8 buggy, race: 10 stops 200→60 km/h every 12 s | 968 °C, **fail** | 657 °C, **fail** | 451 °C, fine |
| Diesel truck with 2 t, village: 8 stops from 50 km/h every 60 s | 200 °C, fine | 124 °C | 87 °C |

On asphalt (grip 0.8), drums stop from 160 km/h in 144 m; disc and sport brakes stop in 126 m, because the tyres limit them. On loose ground (grip 0.4) the tyres limit every brake type.

**On the road,** overheated brakes escalate like the engine does: they glow and smoke (easing off lets them cool), then fade and the stopping distance grows, then they fail and need repair in the garage. The garage warns before you drive out if the brakes can't take the vehicle's top speed and mass.

### What the player sees

The garage shows the car's numbers for a chosen ground (asphalt, dirt, sand, mud): **top speed, 0–60 km/h, steepest climb**, grip, stopping distance, brake temperature, clearance and mass. Cargo joins them with the first haul job.

| Build | Top speed | 0–60 km/h | Climb |
| --- | --- | --- | --- |
| Rattler in buggy, road gearbox, asphalt | 91 km/h | 10 s | 26% |
| Rattler in empty truck, low gearbox, asphalt | 44 km/h | Never reaches it | 6% |
| Diesel in truck, low gearbox, 2 t, broken road | 53 km/h | Never reaches it | 14% |
| Inline four in buggy, road gearbox, asphalt | 164 km/h | 4 s | 47% |

Numbers come from the simplified model. The driving feel will still have to be tuned by hand.

### Saved vehicles

The player gradually builds a fleet and picks a vehicle from it for each job.

- **Garage slots:** 3 at the start, can be bought up to 6. A vehicle in the garage keeps its parts.
- **Vehicle card:** player-given name, colour, photo, the four main numbers and a list of completed jobs.
- **Choosing for a job:** the game shows requirements next to the vehicle's numbers. Shortfalls are highlighted red, but you can still drive out.
- **Blueprints:** a build can be saved as a list of parts. Later it is rebuilt with one click if the parts are available. The game says what is missing.
- **Disassembly:** any vehicle can be taken apart and its parts returned to the shelf without loss.

The limited slots force a choice: keep three narrow vehicles or one all-rounder.

## World and economy

The map is about 1 × 1 km; three zones flow into each other without loading screens. The garage stands in the middle: drive up and its screen opens.

| Zone | Roads | What to do | What to find |
| --- | --- | --- | --- |
| Village and fields | Dirt, mud, hills | Cargo, towing, water pump | Diesel parts in barns |
| Small town | Asphalt, narrow streets | Deliveries, races, shop | New parts for money |
| Desert with junkyards | Sand, dunes | Searching, pulling out vehicles | Rare parts, turbos, V8 |

### Parts

- **Shop:** standard parts, always in stock, more expensive.
- **Junkyard:** scrap piles you take apart with a click. Random part, sometimes worn.
- **Stashes:** a rare part in a place only the right vehicle can reach.
- **Part condition:** worn, normal, new. Worn gives a reliability penalty and is cheap.

### Money

Currency: washers (see `docs/story.md`).

- **Income:** quests, side jobs, selling spare parts and finished engines.
- **Expenses:** parts, bodies, repairs, fuel.
- **Fuel:** a simple gauge. A big engine eats more, so a V8 for milk delivery doesn't pay off.
- **Dead-end protection:** the Rattler and the buggy are kept forever, and a delivery side job is always available.

Starting guideline: a quest pays enough for 1–2 new parts. Exact prices are tuned after the first playtests.

## Quests

Story, characters and tone of lines: `docs/story.md`.

### Eight quests

| # | Quest | Teaches | Works | Doesn't work |
| --- | --- | --- | --- | --- |
| 1 | Granny Halya's milk: 60 kg from the village to town | Assembly, driving | Rattler in buggy | Engine without spark plugs |
| 2 | Water pump: engine without a vehicle, at least 30 N·m, reliability at least 90, small budget | Test stand, saving money | Rattler | V8: too expensive |
| 3 | Antenna on the hill: 300 kg, 25% climb | Low gearbox | Inline four or diesel in a pickup with low gearbox | Rattler: only 12% |
| 4 | Grain: 2 t, broken road, 13% climb | Pulling power beats speed | Diesel in a truck with low gearbox | Rattler doesn't move, inline four gets 11%, diesel with 4×4 only 12% |
| 5 | Race against Max: needs over 140 km/h | Power, aerodynamics, brakes | Inline four in buggy with disc brakes | Rattler: 91 km/h; inline four on drum brakes burns them in the corners |
| 6 | Treasure in the dunes: sand, 15% climb | Drive, tyres | 4×4 pickup with inline four and low gearbox | 2WD on road tyres: 2% |
| 7 | Bus in the swamp: tow with a cable | Mass, grip | Truck with turbo diesel, mud tyres | Light buggy with any engine |
| 8 | The big race: asphalt, dirt and sand in a row | Compromise | Turbo inline four with forged pistons, 4×4 | A build tuned only for speed |

Thresholds of quests 1–6, including the brakes in quest 5, are verified by `docs/reference/balance.py`. Quests 7 and 8 have to be tuned in the game.

Every quest must have at least two working solutions. The player is never forced to build one "correct" vehicle.

### Side jobs

Random short tasks from templates: deliver cargo, tow a vehicle, build an engine to order. They give money between quests.

## Visual style

Low-poly: simple shapes, flat colours, slightly exaggerated proportions. The game stays light on the computer and models can be made without an artist.

- **Vehicles:** short, chubby, big wheels. The engine sticks out of the hood so the player sees their build on the road.
- **Parts:** bigger than in real life and in different colours. A turbo is told apart from a radiator at first glance.
- **Zones:** the village is green and warm, the town is brick, the desert is orange. You know where you are without a map.
- **Characters:** big heads, simple animations, funny mumbling instead of voice acting.
- **Effects:** smoke, sparks and explosions are made of simple shapes too.

| What | Starting budget |
| --- | --- |
| Engine on the stand | up to 15k triangles |
| Vehicle in the world | up to 5k triangles |
| Whole visible scene | up to 200k triangles |
| Textures | One shared colour palette |
| Shadows | Only from vehicles and large objects |

Budgets are approximate. They must be checked on a weak laptop during stage 2.

### Where models and sound come from

| What | Source |
| --- | --- |
| Engines and parts | Our own, built in code with Three.js or by a Blender script |
| Buggy, pickup, truck | Our own, so the engine and wheels fit their sockets exactly |
| Terrain, roads, fences | Generated in game |
| Houses, trees, junk | Ready CC0 packs, e.g. [Kenney](https://kenney-assets.itch.io/car-kit) |
| Characters | Base from a ready pack, our own colours and details |
| Engine sound | Synthesized in the browser, driven by rpm |
| Other sounds, music | Ready free assets |

Every third-party file's licence is recorded in `docs/assets.md`.

## Stack and architecture

The whole game runs in the browser; the demo needs no server.

| What | Choice | Why |
| --- | --- | --- |
| Language | TypeScript, strict | Familiar; types help with part data |
| 3D | Three.js + React Three Fiber | The scene is written as React components |
| Physics | Rapier via [react-three-rapier](https://github.com/pmndrs/react-three-rapier) | Has a ready [vehicle controller](https://rapier.rs/javascript3d/classes/DynamicRayCastVehicleController.html) with raycast wheels |
| UI | React + CSS | Garage, shop, graphs |
| State | Zustand | Simple, doesn't re-render everything |
| Build | Vite | Fast start, static build |
| Tests | Vitest | For engine formulas and quests |
| Saves | IndexedDB | Enough for a single player |
| Models | Blender, glTF, free low-poly packs | Cartoon style without an artist |
| Hosting | GitHub Pages or itch.io | Free, play from a link |

react-three-rapier v2 requires React 19 and Fiber 9.

### Saves

The game saves itself after every garage change, completed quest and found part. There is no save mid-drive: if you quit, the quest restarts.

- **Slots:** 3 separate playthroughs.
- **Saved:** money, parts and their condition, vehicles, blueprints, quest progress.
- **Not saved:** stats. They are recomputed from the parts list, so balance changes never break old vehicles.
- **Version:** every save has a version number; old ones are migrated on load.
- **Backup:** a save can be exported to a file and imported back, because clearing the browser wipes progress.

### Repository layout

```
CLAUDE.md      short: what the game is, commands, rules
docs/
  GDD.md       game mechanics and rules
  story.md     story, characters, tone of lines
  progress.md  what's done, what's next, known issues
  decisions.md decisions and why
  assets.md    third-party files and their licences
  reference/   balance.py, the reference model
src/
  sim/         engine and vehicle, pure functions without React
  data/        parts, bodies, quests in JSON
  garage/      test stand, sockets, camera
  world/       map, driving, physics
  quests/      conditions, progress, side jobs
  store/       state and saves
  ui/          panels, graphs, dialogs
  i18n/        player-facing text, en and uk
tests/
  fixtures/    numbers generated from balance.py
```

### Rules

1. **`sim` knows nothing about 3D.** A build goes in, stats come out. It can be tested on its own and later moved to another engine.
2. **Parts and quests are data, not code.** A new part is one entry in JSON.
3. **Quests are checked by tests.** Each has a build that passes and one that doesn't. A balance change immediately shows what broke.
4. **Every effect is a formula.** Physics in SI units, no hidden bonuses; each simplification is listed in the reference model.

## After the demo

In the demo, jobs are simple: speed, power, pulling force, braking and off-road ability. Later come conditions where the same vehicle behaves differently.

| Mechanic | How it works | What it changes in the build |
| --- | --- | --- |
| Heat | The radiator and the brakes cool worse | Bigger radiator, less boost, better brakes |
| Frost | The engine is hard to start, especially a diesel | New plugs, better battery, preheater |
| Rain and snow | Less grip | Tyres, 4×4 |
| Mountains | Thinner air, naturally aspirated engines weaken; long descents heat the brakes | The turbo becomes more useful; disc or sport brakes |
| Long trips | The engine runs under load for a long time and heats up, fuel runs out | Reliability matters more than power |
| Breakdown on the road | You repair with what you brought | Spare-parts space versus mass |

First big trip: several days through all zones without returning to the garage. Here reliability 63 and reliability 95 finally feel like two different games.

To avoid a rewrite later, the engine and brake formulas take air temperature and altitude as inputs from the start. In the demo these values are constants.

## Stages and requirements

The demo will take roughly 16 weeks at 20 hours a week. This is a rough estimate for one person, not a promise. Each stage ends with something playable.

| Stage | Weeks | Done when |
| --- | --- | --- |
| 1. Test stand | 1–3 | The engine is assembled with clicks, starts, shows a graph and blows up |
| 2. Driving | 4–6 | The buggy drives around a test area; different engines, wheels and brakes feel different |
| 3. First loop | 7–9 | Quests 1–3, money, shop, saved vehicles |
| 4. World | 10–13 | Three zones, junkyard, all bodies, quests 4–6 |
| 5. Final | 14–16 | Quests 7–8, sound, tutorial, release on itch.io |

**Check after stage 1.** Give the stand to 5–10 people. If they're not interested in building and blowing up engines, the world won't save it. Then the mechanic changes first.

### Demo requirements

- [ ] An engine is assembled in under 2 minutes
- [ ] A new player starts their first engine within 5 minutes without outside help
- [ ] Every failure names its cause
- [ ] Every quest has at least two solutions
- [ ] 60 fps on an ordinary laptop
- [ ] First load under 30 MB
- [ ] Progress and saved vehicles survive closing the tab
- [ ] UI in Ukrainian and English

### Risks

| Risk | What we do |
| --- | --- |
| Driving isn't fun | Stage 2 comes before the world and quests; more arcade than realism in the controls, real formulas underneath |
| 3D models eat time | Ready packs, one style, shared parts for all engines |
| Scope grows | New ideas go to the "Later" list, not the current stage |
| Slow in the browser | Small map, low-poly, performance check at every stage |

Decisions made: `docs/decisions.md`.
