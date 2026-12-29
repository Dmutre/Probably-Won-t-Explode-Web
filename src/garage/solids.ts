import { BANK, type BankLayout, type EngineLayout, type Vec3 } from './layout'

// The solid volumes of an engine model, for checking that hoses, pipes and wires go around parts
// instead of through them (tests/garage/routes.test.ts). Rough shapes are enough: a route that clears
// these boxes and cylinders looks right on screen.

export type Solid =
  | {
      readonly name: string
      readonly kind: 'box'
      readonly center: Vec3
      readonly size: Vec3
      /** Box given in a bank's own frame (tilted and mirrored with the bank). */
      readonly bank?: BankLayout
    }
  | {
      readonly name: string
      readonly kind: 'cylinder'
      readonly center: Vec3
      readonly axis: 'x' | 'y' | 'z'
      readonly radiusM: number
      readonly halfLengthM: number
    }

/** Shared with the models so the checked shapes and the drawn ones agree. */
export const ENGINE_PARTS = {
  fanOffsetM: 0.16,
  fanRadiusM: 0.23,
  pulleyZOffsetM: 0.09,
  waterPumpHeightM: 0.27,
  housingOffsetM: 0.07,
  housingLengthM: 0.14,
  housingFrontRadiusShare: 0.62,
  radiatorReferenceKw: 100,
  radiatorCore: { width: 0.56, height: 0.46, depth: 0.05 },
  radiatorTankWidthM: 0.07,
  plenumRadiusM: 0.07,
} as const

export function waterPumpCenter(layout: EngineLayout): Vec3 {
  return [0, layout.crankY + ENGINE_PARTS.waterPumpHeightM, layout.frontZ + ENGINE_PARTS.pulleyZOffsetM]
}

export function fanCenter(layout: EngineLayout): Vec3 {
  const [x, y, z] = waterPumpCenter(layout)
  return [x, y, z + ENGINE_PARTS.fanOffsetM]
}

/** Radiator face size for a cooling capacity: face area grows with the heat shed. */
export function radiatorSize(capacityKw: number): { readonly width: number; readonly height: number } {
  const scale = Math.sqrt(capacityKw / ENGINE_PARTS.radiatorReferenceKw)
  return { width: ENGINE_PARTS.radiatorCore.width * scale, height: ENGINE_PARTS.radiatorCore.height * scale }
}

export function plenumLengthM(layout: EngineLayout): number {
  return layout.isV ? layout.bankLengthM * 0.75 : layout.bankLengthM * 0.85
}

export function engineSolids(layout: EngineLayout, radiatorKw: number): Solid[] {
  const { crankcase, crankY, frontZ, backZ, bankLengthM } = layout
  const crankcaseHeight = crankcase.topY - crankcase.bottomY
  const radiator = radiatorSize(radiatorKw)
  const timingTopY = layout.headTopY - 0.07
  const timingBottomRadius = crankcase.widthM * (layout.isV ? 0.3 : 0.32)
  const timingTopRadius = crankcase.widthM * (layout.isV ? 0.34 : 0.22)
  const timingHalfWidth = Math.max(timingBottomRadius, timingTopRadius)
  const timingBottomY = crankY - timingBottomRadius
  const timingTop = timingTopY + timingTopRadius

  const solids: Solid[] = [
    {
      name: 'crankcase',
      kind: 'box',
      center: [0, crankcase.bottomY + crankcaseHeight / 2, 0],
      size: [crankcase.widthM, crankcaseHeight, bankLengthM],
    },
    {
      name: 'oil pan',
      kind: 'box',
      center: [0, crankcase.bottomY - 0.055, 0],
      size: [crankcase.widthM * 0.86, 0.11, bankLengthM * 0.9],
    },
    {
      name: 'timing cover',
      kind: 'box',
      center: [0, (timingBottomY + timingTop) / 2, frontZ + 0.035],
      size: [timingHalfWidth * 2, timingTop - timingBottomY, 0.07],
    },
    {
      name: 'flywheel housing',
      kind: 'cylinder',
      center: [0, crankY, backZ - ENGINE_PARTS.housingOffsetM],
      axis: 'z',
      radiusM: crankcase.widthM * ENGINE_PARTS.housingFrontRadiusShare,
      halfLengthM: ENGINE_PARTS.housingLengthM / 2,
    },
    {
      name: 'fan',
      kind: 'cylinder',
      center: fanCenter(layout),
      axis: 'z',
      radiusM: ENGINE_PARTS.fanRadiusM,
      halfLengthM: 0.03,
    },
    {
      name: 'radiator',
      kind: 'box',
      center: layout.radiatorCenter,
      size: [radiator.width + ENGINE_PARTS.radiatorTankWidthM * 2, radiator.height + 0.06, 0.08],
    },
    {
      name: 'intake plenum',
      kind: 'cylinder',
      center: layout.intakePlenum,
      axis: 'z',
      radiusM: ENGINE_PARTS.plenumRadiusM,
      halfLengthM: plenumLengthM(layout) / 2,
    },
  ]
  for (const bank of layout.banks) {
    const side = bank.mirror < 0 ? 'left' : 'right'
    solids.push(
      {
        name: `${layout.isV ? `${side} ` : ''}cylinders and head`,
        kind: 'box',
        bank,
        center: [0, (BANK.barrelBottomY + BANK.headTopY) / 2, 0],
        size: [bank.widthM * 1.06, BANK.headTopY - BANK.barrelBottomY, bankLengthM],
      },
      {
        name: `${layout.isV ? `${side} ` : ''}valve cover`,
        kind: 'box',
        bank,
        center: [0, (BANK.headTopY + BANK.coverTopY) / 2 + 0.01, 0],
        size: [bank.widthM * 0.86, BANK.coverTopY - BANK.headTopY + 0.02, bankLengthM * 0.96],
      },
    )
  }
  return solids
}

/** Engine-space point into a bank's own frame (the inverse of bankToEngine). */
function toBankFrame(bank: BankLayout, crankY: number, [x, y, z]: Vec3): Vec3 {
  const dy = y - crankY
  const cos = Math.cos(bank.angleRad)
  const sin = Math.sin(bank.angleRad)
  return [(x * cos + dy * sin) * bank.mirror, -x * sin + dy * cos, z]
}

/** Is the point inside the solid, grown by `marginM` (a tube's radius)? */
export function isInside(solid: Solid, point: Vec3, crankY: number, marginM: number): boolean {
  if (solid.kind === 'box') {
    const p = solid.bank ? toBankFrame(solid.bank, crankY, point) : point
    return [0, 1, 2].every(
      (i) => Math.abs((p[i] ?? 0) - (solid.center[i] ?? 0)) < (solid.size[i] ?? 0) / 2 + marginM,
    )
  }
  const axisIndex = { x: 0, y: 1, z: 2 }[solid.axis]
  const along = Math.abs((point[axisIndex] ?? 0) - (solid.center[axisIndex] ?? 0))
  const radial = Math.hypot(
    ...[0, 1, 2].filter((i) => i !== axisIndex).map((i) => (point[i] ?? 0) - (solid.center[i] ?? 0)),
  )
  return along < solid.halfLengthM + marginM && radial < solid.radiusM + marginM
}
