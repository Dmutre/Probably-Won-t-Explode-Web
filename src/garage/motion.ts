// Visual-only animation state, shared by every moving part of the engine model.
// Real rpm would strobe on screen (6000 rpm is 100 turns a second), so the model turns slower.
export const VISUAL_SPEED_SHARE = 0.12

export const engineMotion = {
  /** Crank angle shown on screen, radians. */
  crankAngleRad: 0,
  /** 0–1: how hot the exhaust glows, from the power the engine is making now. */
  exhaustGlow: 0,
}
