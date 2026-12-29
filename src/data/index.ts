import type { TextKey } from '../i18n'
import type { JobSpec } from '../quests/job'
import type {
  BlockId,
  BlockSpec,
  EngineModel,
  EngineSlot,
  Environment,
  GameData,
  PartCatalog,
  StandModel,
} from '../sim/types'
import type { VehicleData } from '../sim/vehicle'
import blocksJson from './blocks.json'
import economyJson from './economy.json'
import jobsJson from './jobs.json'
import modelJson from './model.json'
import partsJson from './parts.json'
import vehicleJson from './vehicle.json'

// JSON imports widen literals (`"petrol"` becomes `string`), so the shapes are asserted here once
// and checked at runtime by tests/data.test.ts.
export const gameData: GameData = {
  blocks: blocksJson as Readonly<Record<BlockId, BlockSpec>>,
  parts: partsJson as PartCatalog,
  engineModel: modelJson.engineModel satisfies EngineModel,
  standModel: modelJson.stand satisfies StandModel,
  fuels: modelJson.fuels satisfies GameData['fuels'],
  environment: modelJson.environment satisfies Environment,
}

/** Bodies, gearboxes, drive, wheels, brakes and surfaces: the vehicle side of the game (stage 2). */
export const vehicleData = vehicleJson as VehicleData

/** Prices and pay: everything counted in washers. */
export const economy = economyJson

/** The line of jobs, in the order they open. */
export const jobs = jobsJson as readonly JobSpec[]

/** Text keys of a part, looked up by slot and id. */
export function partText(
  slot: EngineSlot,
  part: string,
): { readonly nameKey: TextKey; readonly descKey: TextKey } {
  const catalog: Readonly<Record<string, { readonly nameKey: string; readonly descKey: string }>> =
    gameData.parts[slot]
  const spec = catalog[part]
  if (!spec) throw new Error(`Unknown ${slot} part: ${part}`)
  // Every key is checked against both dictionaries by tests/data.test.ts.
  return { nameKey: spec.nameKey as TextKey, descKey: spec.descKey as TextKey }
}
