import type { BlockId, BoostId, CamId, CoolingId, EngineBuild, PistonsId } from '../../src/sim/types'

/** A build as balance.py writes it: only the slots the reference model knows. */
export type ReferenceEngineBuild = {
  readonly block: string
  readonly pistons?: string
  readonly cam?: string
  readonly boost?: string
  readonly cooling?: string
}

const DIESEL_BLOCKS: readonly string[] = ['diesel4']

/** Fills the slots balance.py doesn't model with parts that leave the numbers unchanged. */
export function referenceBuild(build: ReferenceEngineBuild): EngineBuild {
  const isDiesel = DIESEL_BLOCKS.includes(build.block)
  return {
    block: build.block as BlockId,
    pistons: (build.pistons ?? 'std') as PistonsId,
    cam: (build.cam ?? 'uni') as CamId,
    boost: (build.boost ?? 'none') as BoostId,
    cooling: (build.cooling ?? 'M') as CoolingId,
    plugs: isDiesel ? 'glowNew' : 'sparkNew',
    fuelSystem: isDiesel ? 'injectionPump' : 'carburettor',
    exhaust: 'muffler',
  }
}
