import { ExtrudeGeometry, Shape } from 'three'

// Cast parts drawn as a 2D profile (x across the engine, y up) extruded along the crankshaft.
// Curves instead of boxes are what make a block read as cast iron rather than a crate.

const BEVEL = { bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 } as const

/** Extrudes a profile `depthM` long along z, centred on z = 0. */
function extrude(shape: Shape, depthM: number, curveSegments = 10): ExtrudeGeometry {
  const geometry = new ExtrudeGeometry(shape, { depth: depthM, curveSegments, ...BEVEL })
  geometry.translate(0, 0, -depthM / 2)
  return geometry
}

/** Crankcase: the sides bulge out over the crank and pull in to the oil-pan rail. y runs 0 → height. */
export function crankcaseGeometry(widthM: number, heightM: number, lengthM: number): ExtrudeGeometry {
  const half = widthM / 2
  const shape = new Shape()
  shape.moveTo(-half * 0.86, 0)
  shape.lineTo(half * 0.86, 0)
  shape.quadraticCurveTo(half * 1.1, heightM * 0.45, half * 0.97, heightM)
  shape.lineTo(-half * 0.97, heightM)
  shape.quadraticCurveTo(-half * 1.1, heightM * 0.45, -half * 0.86, 0)
  return extrude(shape, lengthM)
}

/** Oil pan: narrower at the bottom, with rounded lower corners. y runs 0 → −depth. */
export function oilPanGeometry(widthM: number, depthM: number, lengthM: number): ExtrudeGeometry {
  const top = widthM / 2
  const bottom = top * 0.72
  const shape = new Shape()
  shape.moveTo(-top, 0)
  shape.lineTo(top, 0)
  shape.lineTo(bottom + 0.03, -depthM * 0.7)
  shape.quadraticCurveTo(bottom, -depthM, bottom - 0.04, -depthM)
  shape.lineTo(-bottom + 0.04, -depthM)
  shape.quadraticCurveTo(-bottom, -depthM, -bottom - 0.03, -depthM * 0.7)
  shape.lineTo(-top, 0)
  return extrude(shape, lengthM)
}

/** Valve cover: straight flanges at the base and a domed top. y runs 0 → height. */
export function valveCoverGeometry(widthM: number, heightM: number, lengthM: number): ExtrudeGeometry {
  const half = widthM / 2
  const shape = new Shape()
  shape.moveTo(-half, 0)
  shape.lineTo(half, 0)
  shape.quadraticCurveTo(half, heightM * 0.8, half * 0.8, heightM * 0.85)
  shape.quadraticCurveTo(0, heightM * 1.25, -half * 0.8, heightM * 0.85)
  shape.quadraticCurveTo(-half, heightM * 0.8, -half, 0)
  return extrude(shape, lengthM, 14)
}

/**
 * Timing cover: the outline wraps the crank pulley at the bottom and the cam drive at the top,
 * joined by straight flanks. y runs from the crank axis (0) up to `heightM`.
 */
export function timingCoverGeometry(
  bottomRadiusM: number,
  topRadiusM: number,
  heightM: number,
  depthM: number,
): ExtrudeGeometry {
  const shape = new Shape()
  shape.moveTo(bottomRadiusM, 0)
  shape.absarc(0, 0, bottomRadiusM, 0, Math.PI, true)
  shape.lineTo(-topRadiusM, heightM)
  shape.absarc(0, heightM, topRadiusM, Math.PI, 0, true)
  shape.lineTo(bottomRadiusM, 0)
  return extrude(shape, depthM, 16)
}
