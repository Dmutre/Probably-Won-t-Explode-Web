import { describe, expect, it } from 'vitest'
import en from '../src/i18n/en.json'
import uk from '../src/i18n/uk.json'

describe('i18n', () => {
  it('en and uk have the same keys', () => {
    expect(Object.keys(uk).sort()).toEqual(Object.keys(en).sort())
  })

  it('no empty strings', () => {
    for (const text of [...Object.values(en), ...Object.values(uk)]) expect(text.trim()).not.toBe('')
  })
})
