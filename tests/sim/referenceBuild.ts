import type {
  BlockId,
  BoostId,
  CamId,
  CoolingId,
  EngineBuild,
  ExhaustId,
  FuelSystemId,
  PistonsId,
  PlugsId,
} from '../../src/sim/types'

/** A build as balance.py writes it: only the slots the reference model knows. */
export type ReferenceEngineBuild = {
  readonly block: string
  readonly pistons?: string
  readonly cam?: string
  readonly boost?: string
  readonly cooling?: string
  readonly plugs?: string
  readonly fuelSystem?: string
  readonly exhaust?: string
}

const DIESEL_BLOCKS: readonly string[] = ['diesel4']

/** Fills the slots a fixture leaves out with the same defaults balance.py uses. */
export function referenceBuild(build: ReferenceEngineBuild): EngineBuild {
  const isDiesel = DIESEL_BLOCKS.includes(build.block)
  return {
    block: build.block as BlockId,
    pistons: (build.pistons ?? 'std') as PistonsId,
    cam: (build.cam ?? 'uni') as CamId,
    boost: (build.boost ?? 'none') as BoostId,
    cooling: (build.cooling ?? 'M') as CoolingId,
    plugs: (build.plugs ?? (isDiesel ? 'glowNew' : 'sparkNew')) as PlugsId,
    fuelSystem: (build.fuelSystem ?? (isDiesel ? 'injectionPump' : 'carburettor')) as FuelSystemId,
    exhaust: (build.exhaust ?? 'muffler') as ExhaustId,
  }
}
