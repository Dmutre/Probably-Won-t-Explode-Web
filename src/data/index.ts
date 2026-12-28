import type {
  BlockId,
  BlockSpec,
  EngineModel,
  Environment,
  GameData,
  PartCatalog,
  StandModel,
} from '../sim/types'
import blocksJson from './blocks.json'
import modelJson from './model.json'
import partsJson from './parts.json'

// JSON imports widen literals (`"petrol"` becomes `string`), so the shapes are asserted here once
// and checked at runtime by tests/data.test.ts.
export const gameData: GameData = {
  blocks: blocksJson as Readonly<Record<BlockId, BlockSpec>>,
  parts: partsJson as PartCatalog,
  engineModel: modelJson.engineModel satisfies EngineModel,
  standModel: modelJson.stand satisfies StandModel,
  environment: modelJson.environment satisfies Environment,
}
