"""Reference balance model.

    python docs/reference/balance.py           # print engine stats and quest checks
    python docs/reference/balance.py --json    # dump fixtures for the TypeScript tests

A simplified model; every number in the GDD was computed with it. `src/sim` must
produce the same results (see tests/fixtures/balance.json, regenerated with
`npm run fixtures`). Spark plugs, fuel system and exhaust are not modelled yet.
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
BODIES = {"buggy": (450, 0.30, 0.9), "pickup": (1300, 0.36, 1.1), "truck": (2600, 0.45, 3.5)}  # kg, wheel radius (m), CdA
GEARBOXES = {
    "road": ([3.5, 2.0, 1.35, 1.0, 0.8], 3.9),
    "short": ([3.2, 2.1, 1.5, 1.15], 4.4),
    "low": ([6.5, 3.6, 2.1, 1.35, 1.0], 4.6),
}


def engine(block, pistons="std", cam="uni", boost="none", cooling="M"):
    fuel, litres, mass, max_rpm, base, peak = BLOCKS[block]
    limit, rpm_mult = PISTONS[pistons]
    limit *= 1.25 if fuel == "diesel" else 1
    redline = max_rpm * rpm_mult
    bmep = base * CAMS[cam][0] * (1 + 0.85 * BOOST[boost])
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


def vehicle(eng, body, gearbox, awd=False, cargo=0, rolling=0.015, grip=0.8):
    body_mass, radius, cda = BODIES[body]
    gears, final = GEARBOXES[gearbox]
    mass = body_mass + eng["mass"] + cargo + (100 if awd else 0)
    eff, driven = (0.80, 1.0) if awd else (0.88, 0.55)

    def force(v):
        best = max(eng["torque"](max(1000, v / radius * g * final * 9.549)) * g * final * eff / radius for g in gears)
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


SINGLE = engine("single", pistons="old", cooling="S")
I4, DIESEL, V8 = engine("inline4"), engine("diesel4"), engine("v8", cooling="L")
DIRT = dict(rolling=0.037)
HILL = dict(cargo=300, grip=0.6, **DIRT)
GRAIN = dict(cargo=2000, **DIRT)
DUNE = dict(rolling=0.20, grip=0.4)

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
]

# Builds exported as fixtures. Keys match the part ids in src/data.
ENGINE_CASES = [
    dict(block=b, pistons=p, cam=c, boost=t, cooling=k)
    for b in BLOCKS for p in PISTONS for c in CAMS for t in BOOST for k in COOLING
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
CURVE_RPM = list(range(1000, 8001, 500))


def engine_fixture(case):
    e = engine(**case)
    stats = {k: v for k, v in e.items() if k != "torque"}
    return {"build": case, "stats": stats, "curve": [[n, e["torque"](n)] for n in CURVE_RPM]}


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
