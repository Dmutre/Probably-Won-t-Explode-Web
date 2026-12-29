"""Reference balance model.

    python docs/reference/balance.py           # print engine stats and quest checks
    python docs/reference/balance.py --json    # dump fixtures for the TypeScript tests

A simplified physical model; every number in the GDD was computed with it.
Every effect is a physical formula in SI units (see GDD, pillar 5). Simplifications
are listed in SIMPLIFICATIONS below. `src/sim` must
produce the same results (see tests/fixtures/balance.json, regenerated with
`npm run fixtures`). Spark plugs, fuel system and exhaust change BMEP (combustion and breathing efficiency).
"""
import json
import math
import sys

# fuel, displacement (L), mass (kg), max rpm, BMEP (bar), rpm of peak torque
BLOCKS = {
    "single": ("petrol", 0.5, 45, 5000, 8.5, 3000),
    "inline4": ("petrol", 1.6, 115, 6500, 9.5, 3800),
    "diesel4": ("diesel", 2.2, 190, 4500, 8.0, 2000),
    "v8": ("petrol", 5.0, 250, 6000, 9.5, 3600),
}
PISTONS = {"old": (11, 0.85), "std": (15, 1.0), "forged": (22, 1.15)}  # pressure limit (bar), rpm multiplier
CAMS = {"low": (1.05, 0.75), "uni": (1.0, 1.0), "sport": (0.97, 1.35)}  # torque multiplier, peak rpm shift
BOOST = {"none": 0.0, "small": 0.5, "big": 1.0}
COOLING = {"S": 45, "M": 100, "L": 200}  # kW the radiator can shed
# BMEP multipliers. Worn plugs burn the mixture incompletely; injection mixes it better;
# a straight pipe has less back-pressure, so the cylinders breathe a little better.
PLUGS = {"sparkWorn": 0.95, "sparkNew": 1.0, "glowWorn": 0.95, "glowNew": 1.0}
FUEL_SYSTEMS = {"carburettor": (1.0, 1.0), "injector": (1.04, 0.9), "injectionPump": (1.0, 1.0)}  # BMEP ×, consumption ×
EXHAUSTS = {"muffler": (1.0, 0), "straightPipe": (1.03, 10)}  # BMEP ×, extra loudness (dB)
BODIES = {"buggy": (450, 0.30, 0.9), "pickup": (1300, 0.36, 1.1), "truck": (2600, 0.45, 3.5)}  # kg, wheel radius (m), CdA
GEARBOXES = {
    "road": ([3.5, 2.0, 1.35, 1.0, 0.8], 3.9),
    "short": ([3.2, 2.1, 1.5, 1.15], 4.4),
    "low": ([6.5, 3.6, 2.1, 1.35, 1.0], 4.6),
}
WHEELS = {"small": (0.85, -20, 0.85), "std": (1.0, 0, 1.0), "large": (1.2, 40, 1.25)}  # radius ×, mass kg (all four), clearance ×
# thermal mass (kJ/K), fade starts (°C), failure (°C), cooling (kW/K above ambient), friction coefficient
BRAKES = {"drum": (7.4, 300, 450, 0.05, 0.7), "disc": (9.2, 450, 650, 0.10, 0.9), "sport": (11.0, 600, 800, 0.18, 1.1)}
# Tyre grip as a share of the surface's grip, per kind of ground. All-terrain is the reference (1.0).
TYRES = {
    "road": {"asphalt": 1.1, "dirt": 0.85, "sand": 0.6, "mud": 0.5},
    "allTerrain": {"asphalt": 1.0, "dirt": 1.0, "sand": 1.0, "mud": 1.0},
    "mud": {"asphalt": 0.85, "dirt": 1.05, "sand": 1.1, "mud": 1.35},
}
AMBIENT_C = 20
G = 9.81

SIMPLIFICATIONS = """
- Torque curve is a two-sided parabola around the peak, not measured data.
- Rotating mass of wheels and drivetrain is ignored in acceleration.
- All braking energy goes into the brakes (no engine braking, no air drag while braking).
- Brakes are one lumped thermal mass that cools by Newton's law of cooling.
- Plugs, fuel system and exhaust scale BMEP by a constant factor at every rpm.
- Test stand (src/sim/stand.ts, not modelled here): the coolant takes as much heat as the shaft delivers;
  cylinder pressure scales with throttle; the dyno is a water brake (torque ∝ ω²); the thermal cycle runs
  10× faster so a test takes seconds; the torque cut at the redline is the rev limiter.
- Brake fade is linear between the fade and failure temperatures, down to 40% friction.
- Tyres on the road (src/sim/handling.ts, not modelled here): cornering force is a two-parameter Pacejka
  curve per kind of ground; cornering grip is 1.25× the surface's grip and never drops below 55% of it while
  the tyre also pulls or brakes, so a keyboard can hold the car; a spinning wheel keeps its full pull;
  a locked wheel slides with 80% grip; caster is a fixed share of the slide angle; the handbrake adds no heat.
- Engine heat on the road (src/sim/engineHealth.ts, not modelled here): as on the stand, but the radiator's rating
  scales with air speed^0.6 up to 20 m/s, never below the fan's 20%; the clutch and the brakes add no heat to it.
- Clutch and stalling (src/sim/clutch.ts and ignition.ts, not modelled here): the clutch grips by the square of its
  travel and neither heats nor wears; spinning wheels have no inertia of their own; combustion fades to 30% between
  idle and the stalling rpm; at part throttle friction and pumping scale with how far the throttle is shut.
"""


def engine(block, pistons="std", cam="uni", boost="none", cooling="M", plugs=None, fuel_system=None, exhaust="muffler"):
    fuel, litres, mass, max_rpm, base, peak = BLOCKS[block]
    plugs = plugs or ("glowNew" if fuel == "diesel" else "sparkNew")
    fuel_system = fuel_system or ("injectionPump" if fuel == "diesel" else "carburettor")
    breathing = PLUGS[plugs] * FUEL_SYSTEMS[fuel_system][0] * EXHAUSTS[exhaust][0]
    limit, rpm_mult = PISTONS[pistons]
    limit *= 1.25 if fuel == "diesel" else 1
    redline = max_rpm * rpm_mult
    bmep = base * CAMS[cam][0] * breathing * (1 + 0.85 * BOOST[boost])
    peak = min(peak * CAMS[cam][1], redline * 0.8)
    if boost == "big":
        peak = min(peak * 1.15, redline * 0.8)
    top = 7.96 * bmep * litres

    def torque(rpm):
        if rpm > redline:
            return 0.0
        k = 0.45 if rpm < peak else 0.55
        return max(0.0, top * (1 - k * ((rpm - peak) / peak) ** 2))

    kw = max(torque(n) * n / 9549 for n in range(800, int(redline), 50))
    load, heat = bmep / limit, kw / COOLING[cooling]
    rel = 100 - max(0, load - 0.7) * 130 - max(0, heat - 0.8) * 120
    return {"mass": mass, "nm": top, "kw": kw, "load": load, "heat": heat,
            "reliability": max(0, min(100, rel)), "redline": redline, "peak_rpm": peak,
            "bmep": bmep, "torque": torque}


def vehicle_mass(eng, body, wheels="std", awd=False, cargo=0):
    return BODIES[body][0] + eng["mass"] + cargo + (100 if awd else 0) + WHEELS[wheels][1]


def vehicle(eng, body, gearbox, awd=False, cargo=0, rolling=0.015, grip=0.8, wheels="std", tyres="allTerrain",
            ground="asphalt"):
    grip *= TYRES[tyres][ground]
    body_mass, radius, cda = BODIES[body]
    radius *= WHEELS[wheels][0]
    gears, final = GEARBOXES[gearbox]
    mass = vehicle_mass(eng, body, wheels, awd, cargo)
    eff, driven = (0.80, 1.0) if awd else (0.88, 0.55)

    def force(v):
        best = max(eng["torque"](max(1000, v / radius * g * final * 60 / (2 * math.pi))) * g * final * eff / radius for g in gears)
        return min(best, grip * mass * 9.81 * driven)

    def drag(v):
        return rolling * mass * 9.81 + 0.6 * cda * v * v

    v = t = 0.0
    t60 = None
    while t < 90:
        a = (force(v) - drag(v)) / mass
        if a <= 0.005:
            break
        v, t = v + a * 0.05, t + 0.05
        if t60 is None and v >= 60 / 3.6:
            t60 = t
    s = max(force(x / 2) for x in range(1, 10)) / (mass * 9.81) - rolling
    return {"kmh": v * 3.6, "t60": t60, "grade": 100 * math.tan(math.asin(max(-1, min(0.99, s))))}


def brake_friction(brakes, temp_c):
    """Friction coefficient of the brakes at a temperature: full below fade, 40% at failure."""
    _, fade, fail, _, mu = BRAKES[brakes]
    if temp_c <= fade:
        return mu
    return mu * (1 - 0.6 * min(1.0, (temp_c - fade) / (fail - fade)))


def stopping_distance(v_kmh, brakes, grip=0.8, temp_c=AMBIENT_C):
    """Distance in metres to stop from v: d = v² / (2a), a limited by brakes and by tyre grip."""
    v = v_kmh / 3.6
    a = G * min(grip, brake_friction(brakes, temp_c))
    return v * v / (2 * a)


def brake_heat(mass, brakes, v_from_kmh, v_to_kmh, stops, interval_s):
    """Peak brake temperature over a series of identical stops.

    Each stop adds ΔT = ½·m·(v1² − v2²) / C; between stops the brakes cool as
    T = T_amb + (T − T_amb)·e^(−h·t/C).
    """
    c, fade, fail, h, _ = BRAKES[brakes]
    energy_kj = 0.5 * mass * ((v_from_kmh / 3.6) ** 2 - (v_to_kmh / 3.6) ** 2) / 1000
    temp = peak = AMBIENT_C
    for _ in range(stops):
        temp += energy_kj / c
        peak = max(peak, temp)
        temp = AMBIENT_C + (temp - AMBIENT_C) * math.exp(-h * interval_s / c)
    return {"peak_c": peak, "fades": peak > fade, "fails": peak > fail}


SINGLE = engine("single", pistons="old", cooling="S")
I4, DIESEL, V8 = engine("inline4"), engine("diesel4"), engine("v8", cooling="L")
DIRT = dict(rolling=0.037)
HILL = dict(cargo=300, grip=0.6, **DIRT)
GRAIN = dict(cargo=2000, **DIRT)
DUNE = dict(rolling=0.20, grip=0.4, ground="sand")
RACE_BRAKING = dict(v_to_kmh=60, stops=10, interval_s=12)  # ten hard corners, one every 12 s
I4_BUGGY = vehicle_mass(I4, "buggy")
V8_BUGGY = vehicle_mass(V8, "buggy")

CHECKS = [
    ("q1 milk: single in buggy drives", vehicle(SINGLE, "buggy", "road", cargo=60, rolling=0.025)["kmh"] > 60),
    ("q2 pump: single qualifies", SINGLE["nm"] >= 30 and SINGLE["reliability"] >= 90),
    ("q3 antenna: inline4 climbs 25%", vehicle(I4, "pickup", "low", **HILL)["grade"] >= 25),
    ("q3 antenna: diesel climbs 25%", vehicle(DIESEL, "pickup", "low", **HILL)["grade"] >= 25),
    ("q3 antenna: single does not", vehicle(SINGLE, "pickup", "low", **HILL)["grade"] < 25),
    ("q4 grain: diesel climbs 13%", vehicle(DIESEL, "truck", "low", **GRAIN)["grade"] >= 13),
    ("q4 grain: diesel 4x4 does not", vehicle(DIESEL, "truck", "low", awd=True, **GRAIN)["grade"] < 13),
    ("q4 grain: inline4 does not", vehicle(I4, "truck", "low", **GRAIN)["grade"] < 13),
    ("q5 race: inline4 faster than 140", vehicle(I4, "buggy", "road")["kmh"] > 140),
    ("q5 race: single slower", vehicle(SINGLE, "buggy", "road")["kmh"] < 140),
    ("q6 dunes: pickup 4x4 climbs 15%", vehicle(I4, "pickup", "low", awd=True, **DUNE)["grade"] >= 15),
    ("q6 dunes: pickup 2WD does not", vehicle(I4, "pickup", "low", **DUNE)["grade"] < 15),
    ("brakes: rattler buggy is fine on drums", not brake_heat(vehicle_mass(SINGLE, "buggy"), "drum", 90, 40, 10, 12)["fades"]),
    ("brakes: inline4 buggy race burns drums", brake_heat(I4_BUGGY, "drum", 160, **RACE_BRAKING)["fails"]),
    ("brakes: inline4 buggy race holds on discs", not brake_heat(I4_BUGGY, "disc", 160, **RACE_BRAKING)["fades"]),
    ("brakes: v8 buggy race burns discs", brake_heat(V8_BUGGY, "disc", 200, **RACE_BRAKING)["fails"]),
    ("brakes: v8 buggy race holds on sport", not brake_heat(V8_BUGGY, "sport", 200, **RACE_BRAKING)["fades"]),
    ("brakes: loaded truck in village is fine on drums",
     not brake_heat(vehicle_mass(DIESEL, "truck", cargo=2000), "drum", 50, 0, 8, 60)["fades"]),
    ("tyres: road tyres lose the dunes", vehicle(I4, "pickup", "low", awd=True, tyres="road", **DUNE)["grade"]
     < vehicle(I4, "pickup", "low", awd=True, **DUNE)["grade"]),
    ("tyres: mud tyres climb more in sand", vehicle(I4, "pickup", "low", awd=True, tyres="mud", **DUNE)["grade"]
     > vehicle(I4, "pickup", "low", awd=True, **DUNE)["grade"]),
    ("wheels: large wheels lower climb", vehicle(DIESEL, "truck", "low", wheels="large", **GRAIN)["grade"]
     < vehicle(DIESEL, "truck", "low", **GRAIN)["grade"]),
]

# Builds exported as fixtures. Keys match the part ids in src/data.
ENGINE_CASES = [
    dict(block=b, pistons=p, cam=c, boost=t, cooling=k)
    for b in BLOCKS for p in PISTONS for c in CAMS for t in BOOST for k in COOLING
]
ENGINE_CASES += [
    dict(block=b, plugs=p) for b, p in [("single", "sparkWorn"), ("inline4", "sparkWorn"), ("diesel4", "glowWorn")]
] + [
    dict(block=b, fuel_system="injector", exhaust=e) for b in ("inline4", "v8") for e in EXHAUSTS
] + [
    dict(block="inline4", boost="big", pistons="forged", cooling="L", fuel_system="injector", exhaust="straightPipe"),
]
VEHICLE_CASES = [
    dict(engine=dict(block="single", pistons="old", cooling="S"), body="buggy", gearbox="road", cargo=60, rolling=0.025),
    dict(engine=dict(block="single", pistons="old", cooling="S"), body="buggy", gearbox="road"),
    dict(engine=dict(block="single", pistons="old", cooling="S"), body="buggy", gearbox="road", awd=True),
    dict(engine=dict(block="single", pistons="old", cooling="S"), body="buggy", gearbox="road", **DUNE),
    dict(engine=dict(block="single", pistons="old", cooling="S"), body="buggy", gearbox="road", awd=True, **DUNE),
    dict(engine=dict(block="single", pistons="old", cooling="S"), body="truck", gearbox="road"),
    dict(engine=dict(block="single", pistons="old", cooling="S"), body="truck", gearbox="low"),
    dict(engine=dict(block="single", pistons="old", cooling="S"), body="pickup", gearbox="low", **HILL),
    dict(engine=dict(block="inline4"), body="buggy", gearbox="road"),
    dict(engine=dict(block="inline4"), body="pickup", gearbox="low", **HILL),
    dict(engine=dict(block="inline4"), body="pickup", gearbox="low", **DUNE),
    dict(engine=dict(block="inline4"), body="pickup", gearbox="low", awd=True, **DUNE),
    dict(engine=dict(block="inline4"), body="truck", gearbox="low", **GRAIN),
    dict(engine=dict(block="diesel4"), body="pickup", gearbox="low", **HILL),
    dict(engine=dict(block="diesel4"), body="truck", gearbox="low", **GRAIN),
    dict(engine=dict(block="diesel4"), body="truck", gearbox="low", awd=True, **GRAIN),
    dict(engine=dict(block="v8", cooling="L"), body="buggy", gearbox="road"),
    dict(engine=dict(block="v8", cooling="L"), body="truck", gearbox="low", **GRAIN),
]
VEHICLE_CASES += [
    dict(engine=dict(block="inline4"), body="buggy", gearbox="road", wheels=w) for w in WHEELS
] + [
    dict(engine=dict(block="inline4"), body="pickup", gearbox="low", awd=True, tyres=t, **DUNE) for t in TYRES
] + [
    dict(engine=dict(block="inline4"), body="buggy", gearbox="road", tyres=t) for t in TYRES
] + [
    dict(engine=dict(block="diesel4"), body="truck", gearbox="low", wheels=w, **GRAIN) for w in WHEELS
]
BRAKE_CASES = [
    dict(mass=m, brakes=b, v_from_kmh=v1, v_to_kmh=v2, stops=n, interval_s=t)
    for b in BRAKES
    for m, v1, v2, n, t in [(495, 90, 40, 10, 12), (565, 160, 60, 10, 12), (700, 200, 60, 10, 12), (4790, 50, 0, 8, 60)]
]
STOP_CASES = [dict(v_kmh=v, brakes=b, grip=g, temp_c=t)
              for v in (60, 160) for b in BRAKES for g in (0.8, 0.4) for t in (AMBIENT_C, 500)]
CURVE_RPM = list(range(1000, 8001, 500))


def engine_fixture(case):
    e = engine(**case)
    stats = {k: v for k, v in e.items() if k != "torque"}
    build = {("fuelSystem" if k == "fuel_system" else k): v for k, v in case.items()}  # TypeScript naming
    return {"build": build, "stats": stats, "curve": [[n, e["torque"](n)] for n in CURVE_RPM]}


def vehicle_fixture(case):
    args = {k: v for k, v in case.items() if k != "engine"}
    return {"build": case, "result": vehicle(engine(**case["engine"]), **args)}


def rounded(x):
    # Rounding keeps the file identical across platforms whose libm differs in the last bits.
    if isinstance(x, float):
        return round(x, 6)
    if isinstance(x, dict):
        return {k: rounded(v) for k, v in x.items()}
    if isinstance(x, list):
        return [rounded(v) for v in x]
    return x


def fixtures():
    return rounded({
        "_comment": "Generated by docs/reference/balance.py --json. Do not edit by hand.",
        "engines": [engine_fixture(c) for c in ENGINE_CASES],
        "vehicles": [vehicle_fixture(c) for c in VEHICLE_CASES],
        "brakeHeat": [{"build": c, "result": brake_heat(**c)} for c in BRAKE_CASES],
        "stopping": [{"build": c, "metres": stopping_distance(**c)} for c in STOP_CASES],
        "checks": [{"name": n, "ok": ok} for n, ok in CHECKS],
    })


if __name__ == "__main__":
    if "--json" in sys.argv:
        json.dump(fixtures(), sys.stdout, indent=1)
        sys.stdout.write("\n")
        raise SystemExit(0)
    for name, e in {"single": SINGLE, "inline4": I4, "diesel4": DIESEL, "v8": V8}.items():
        print(f"{name:8} {e['nm']:.0f} N·m  {e['kw']:.0f} kW  reliability {e['reliability']:.0f}")
    for name, ok in CHECKS:
        print("ok  " if ok else "FAIL", name)
    raise SystemExit(0 if all(ok for _, ok in CHECKS) else 1)
