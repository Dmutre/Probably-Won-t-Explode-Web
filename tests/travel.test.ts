import { beforeEach, describe, expect, it } from 'vitest'
import { jobs } from '../src/data'
import { useCareerStore } from '../src/store/careerStore'
import { useGameStore } from '../src/store/gameStore'
import { useJobStore } from '../src/store/jobStore'
import { NEW_GAME } from '../src/store/saveFormat'
import { driveOut, goToGarage } from '../src/store/travel'

describe('between the garage and the road', () => {
  beforeEach(() => {
    goToGarage('jobs')
    useCareerStore.getState().restore(NEW_GAME)
  })

  it('a job puts its load on the car, and coming home takes it off', () => {
    const [milk] = jobs
    if (!milk) throw new Error('no jobs')
    driveOut(milk)
    expect(useGameStore.getState()).toMatchObject({ mode: 'drive', vehicle: { cargoKg: milk.cargoKg } })
    goToGarage()
    expect(useGameStore.getState()).toMatchObject({ mode: 'garage', vehicle: { cargoKg: 0 } })
    expect(useJobStore.getState().active).toBeNull()
  })

  it('a ride without a job leaves the load of the job looked at behind', () => {
    useJobStore.getState().select('goat')
    driveOut(null)
    expect(useJobStore.getState()).toMatchObject({ active: null, selected: null })
  })
})
