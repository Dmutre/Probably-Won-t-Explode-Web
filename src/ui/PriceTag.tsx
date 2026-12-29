import { useT } from '../i18n'
import { costOf, isReady, type ShopItem } from '../quests/shop'
import { useCareerStore } from '../store/careerStore'

/** What fitting a part costs right now, and whether there are washers for it. */
export function useOffer(item: ShopItem) {
  const inventory = useCareerStore((s) => s.inventory)
  const isFreeGarage = useCareerStore((s) => s.shelved !== null)
  const cost = isFreeGarage ? 0 : costOf(inventory, item)
  return {
    cost,
    missing: Math.max(0, cost - inventory.washers),
    isBroken: !isFreeGarage && inventory.broken.includes(item),
    isOnShelf: isFreeGarage || isReady(inventory, item),
  }
}

/** "Buy 60", "Mend 18", "20 washers short" or nothing for a part already on the shelf. */
export function PriceTag({ item }: { readonly item: ShopItem }) {
  const t = useT()
  const { cost, missing, isBroken, isOnShelf } = useOffer(item)
  if (isOnShelf) return null
  const price = isBroken
    ? cost === 0
      ? t('shop.mendFree')
      : t('shop.mend', { count: cost })
    : t('shop.buy', { count: cost })
  return (
    <span className={missing > 0 ? 'price short' : 'price'}>
      {price}
      {missing > 0 && ` · ${t('shop.missing', { count: missing })}`}
    </span>
  )
}
