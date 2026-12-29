// Shared types of the engine simulation. Ids match docs/decisions.md and docs/reference/balance.py.

export type Fuel = 'petrol' | 'diesel'

export type BlockId = 'single' | 'inline4' | 'diesel4' | 'v8'
export type PistonsId = 'old' | 'std' | 'forged'
export type CamId = 'low' | 'uni' | 'sport'
export type BoostId = 'none' | 'small' | 'big'
export type CoolingId = 'S' | 'M' | 'L'
export type PlugsId = 'sparkWorn' | 'sparkNew' | 'glowWorn' | 'glowNew'
export type FuelSystemId = 'carburettor' | 'injector' | 'injectionPump'
export type ExhaustId = 'muffler' | 'straightPipe'

export type EngineSlot = 'pistons' | 'cam' | 'boost' | 'cooling' | 'plugs' | 'fuelSystem' | 'exhaust'

/** A build is just the list of installed parts. Stats are always recomputed from it. */
export type EngineBuild = {
  readonly block: BlockId
  readonly pistons: PistonsId
  readonly cam: CamId
  readonly boost: BoostId
  readonly cooling: CoolingId
  readonly plugs: PlugsId
  readonly fuelSystem: FuelSystemId
  readonly exhaust: ExhaustId
}

/** Air conditions. Constant in the demo; the formulas take them so climate can be added later. */
export type Environment = {
  readonly airTempC: number
  readonly altitudeM: number
}

export type BlockSpec = {
  readonly fuel: Fuel
  readonly cylinders: number
  readonly layout: 'inline' | 'v'
  readonly displacementL: number
  readonly massKg: number
  readonly maxRpm: number
  readonly baseBmepBar: number
  readonly peakTorqueRpm: number
  /** Crankshaft and flywheel rotational inertia. */
  readonly inertiaKgM2: number
  /** Below this the crank no longer carries itself to the next power stroke and the engine dies. */
  readonly stallRpm: number
  /** Heat needed to warm the block and its coolant by one kelvin. */
  readonly thermalMassKjPerK: number
}

type PartBase = {
  readonly nameKey: string
  readonly descKey: string
  readonly price: number
  /** Only these fuels can take the part; absent means any fuel. */
  readonly fuels?: readonly Fuel[]
}

export type PistonsSpec = PartBase & { readonly pressureLimitBar: number; readonly rpmMultiplier: number }
export type CamSpec = PartBase & { readonly bmepMultiplier: number; readonly peakRpmMultiplier: number }
export type BoostSpec = PartBase & { readonly boostLevel: number; readonly peakRpmMultiplier: number }
export type CoolingSpec = PartBase & { readonly capacityKw: number }
export type PlugsSpec = PartBase & { readonly bmepMultiplier: number; readonly isWorn: boolean }
export type FuelSystemSpec = PartBase & {
  readonly bmepMultiplier: number
  readonly consumptionMultiplier: number
}
export type ExhaustSpec = PartBase & { readonly bmepMultiplier: number; readonly loudnessDb: number }

export type PartCatalog = {
  readonly pistons: Readonly<Record<PistonsId, PistonsSpec>>
  readonly cam: Readonly<Record<CamId, CamSpec>>
  readonly boost: Readonly<Record<BoostId, BoostSpec>>
  readonly cooling: Readonly<Record<CoolingId, CoolingSpec>>
  readonly plugs: Readonly<Record<PlugsId, PlugsSpec>>
  readonly fuelSystem: Readonly<Record<FuelSystemId, FuelSystemSpec>>
  readonly exhaust: Readonly<Record<ExhaustId, ExhaustSpec>>
}

/** Tuning constants of the simplified engine model (see balance.py). */
export type EngineModel = {
  /** How much one unit of boost level raises BMEP: bmep × (1 + gain × level). */
  readonly boostBmepGain: number
  /** Piston pressure limit multiplier for diesel blocks. */
  readonly dieselPistonLimitMultiplier: number
  /** Peak torque can't sit above this fraction of the redline. */
  readonly peakRpmMaxShareOfRedline: number
  /** Parabola falloff of the torque curve below and above the peak. */
  readonly falloffBelowPeak: number
  readonly falloffAbovePeak: number
  /** Power is the best of torque · rpm sampled from this rpm in these steps. */
  readonly powerSampleStartRpm: number
  readonly powerSampleStepRpm: number
  /** Reliability drops when load or heat is above these shares, by these points per unit. */
  readonly loadSafeShare: number
  readonly heatSafeShare: number
  readonly loadPenaltyPerUnit: number
  readonly heatPenaltyPerUnit: number
}

/** Test stand constants (see stand.ts). */
export type StandModel = {
  readonly idleRpm: number
  /** The idle governor never opens the throttle further than this. */
  readonly idleThrottleMax: number
  /** Throttle the governor adds per share of rpm below idle. */
  readonly idleGovernorGain: number
  readonly frictionNmPerLitrePerKrpm: number
  /** Coolant temperature at which the radiator sheds exactly its rated power. */
  readonly radiatorRatedTempC: number
  readonly warningTempC: number
  readonly boilTempC: number
  /** The stand runs a shortened thermal cycle so a test takes seconds, not minutes. */
  readonly thermalTimeScale: number
  readonly overpressureStressPerS: number
  readonly overrevShareOfRedline: number
  readonly overrevStressPerS: number
  readonly misfireThrottleShare: number
  readonly misfireStressPerS: number
  readonly misfireEveryCyclesAtIdle: number
  readonly misfireEveryCyclesAtFullThrottle: number
  readonly stressRecoveryPerS: number
  readonly warningStress: number
  readonly powerLossStress: number
  readonly powerLossTorqueShare: number
  /** Longest integration step; longer steps are split. */
  readonly maxStepS: number
  /** The starter motor turns the crank this fast while cranking. */
  readonly starterRpm: number
  readonly crankTimeS: number
  readonly wornPlugsCrankMultiplier: number
  readonly dieselCrankMultiplier: number
  /** Right after catching the governor holds a fast idle (like a choke), this share above idle... */
  readonly fastIdleShare: number
  /** ...for this long, then settles to normal idle. */
  readonly fastIdleS: number
  /** With the ignition off, pumping and compression drag the crank down with this torque per litre. */
  readonly engineBrakeNmPerLitre: number
  /** Below this the last compression stroke stops the crank. */
  readonly stopRpm: number
  /** Sound level of an engine burning 1 kW; it rises 10 dB for every tenfold power (sound power ∝ power). */
  readonly noiseDbAt1Kw: number
}

export type FuelSpec = {
  /** Brake-specific fuel consumption: grams of fuel per kWh of work. */
  readonly bsfcGPerKwh: number
  readonly densityKgPerL: number
}

export type GameData = {
  readonly blocks: Readonly<Record<BlockId, BlockSpec>>
  readonly parts: PartCatalog
  readonly engineModel: EngineModel
  readonly standModel: StandModel
  readonly fuels: Readonly<Record<Fuel, FuelSpec>>
  readonly environment: Environment
}

export type TorqueCurve = {
  readonly peakTorqueNm: number
  readonly peakRpm: number
  readonly redlineRpm: number
  readonly falloffBelowPeak: number
  readonly falloffAbovePeak: number
}

export type EngineStats = {
  readonly massKg: number
  readonly fuel: Fuel
  readonly bmepBar: number
  readonly peakTorqueNm: number
  readonly peakPowerKw: number
  readonly peakPowerRpm: number
  readonly peakRpm: number
  readonly redlineRpm: number
  /** Cylinder pressure as a share of what the pistons survive; above 1 they give out. */
  readonly load: number
  /** Peak power as a share of what the radiator sheds; above 1 it overheats. */
  readonly heat: number
  /** 0–100. */
  readonly reliability: number
  readonly curve: TorqueCurve
  readonly displacementL: number
  readonly coolingCapacityKw: number
  readonly hasWornPlugs: boolean
  readonly fuelConsumptionMultiplier: number
  readonly fuelSpec: FuelSpec
  readonly exhaustLoudnessDb: number
  readonly inertiaKgM2: number
  /** Below this the crank no longer carries itself to the next power stroke and the engine dies. */
  readonly stallRpm: number
  readonly thermalMassKjPerK: number
}
