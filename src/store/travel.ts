import type { JobSpec } from '../quests/job'
import { type GarageView, useDriveStore, useGameStore } from './gameStore'
import { useJobStore } from './jobStore'
import { useStandStore } from './standStore'

// Between the garage and the road.

export function goToGarage(view?: GarageView): void {
  useJobStore.getState().drop()
  const { garageView, setGarageView, setMode } = useGameStore.getState()
  setGarageView(view ?? garageView)
  setMode('garage')
}

/** Drives out with the stand's engine in the car, on a job or just for a ride. */
export function driveOut(job: JobSpec | null): void {
  const { stats, stand, stop } = useStandStore.getState()
  if (stats === null || stand.failure !== null) return
  stop()
  if (job) useJobStore.getState().take(job)
  // A job only looked at leaves its load in the garage.
  else useJobStore.getState().select(null)
  useDriveStore.setState({ bestSpeedKmh: 0, zeroTo60S: null })
  useGameStore.getState().setMode('drive')
}
