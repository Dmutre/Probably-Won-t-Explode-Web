import { type IDBPDatabase, openDB } from 'idb'
import { carParts } from '../sim'
import { useCareerStore } from './careerStore'
import { useGameStore } from './gameStore'
import { NEW_GAME, parseSave, SAVE_VERSION, type SaveGame } from './saveFormat'
import { useStandStore } from './standStore'

// The game saves itself in IndexedDB a moment after anything worth keeping changes.

const DATABASE = 'probably-wont-explode'
const STORE = 'saves'
const SLOT = 'main'
const SAVE_AFTER_MS = 300

function openSaves(): Promise<IDBPDatabase> {
  return openDB(DATABASE, 1, {
    upgrade: (db) => {
      db.createObjectStore(STORE)
    },
  })
}

function currentSave(): SaveGame {
  const { inventory, finishedJobs, shelved } = useCareerStore.getState()
  // The free garage is a toy: what is saved is the real car waiting behind it.
  const build = shelved?.build ?? useStandStore.getState().build
  const parts = shelved?.carParts ?? carParts(useGameStore.getState().vehicle)
  return { version: SAVE_VERSION, inventory, finishedJobs, build, carParts: parts }
}

/** Loads the last game and keeps saving from then on. Without storage (private windows) the game still runs. */
export async function startSaving(): Promise<void> {
  let db: IDBPDatabase
  try {
    db = await openSaves()
    const saved = parseSave(await db.get(STORE, SLOT))
    if (saved) useCareerStore.getState().restore(saved)
  } catch (error) {
    console.warn('No saved games in this browser:', error)
    return
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  let written = JSON.stringify(currentSave())
  const saveSoon = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const save = currentSave()
      const text = JSON.stringify(save)
      if (text === written) return
      written = text
      db.put(STORE, save, SLOT).catch((error) => console.warn('The game was not saved:', error))
    }, SAVE_AFTER_MS)
  }
  useCareerStore.subscribe(saveSoon)
  useGameStore.subscribe((state, before) => {
    if (state.vehicle !== before.vehicle) saveSoon()
  })
  useStandStore.subscribe((state, before) => {
    if (state.build !== before.build) saveSoon()
  })
}

/** Back to the wheezing Rattler and an empty wallet. */
export function startOver(): void {
  useCareerStore.getState().restore(NEW_GAME)
}
