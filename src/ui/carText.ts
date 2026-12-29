import type { TextKey } from '../i18n'
import type { CarParts, CarSlot } from '../sim'

/** Text keys of a car part. Every key is checked against both dictionaries by tests/data.test.ts. */
export function carPartText(slot: CarSlot, part: CarParts[CarSlot]) {
  return {
    nameKey: `car.${slot}.${part}.name` as TextKey,
    descKey: `car.${slot}.${part}.desc` as TextKey,
  }
}
