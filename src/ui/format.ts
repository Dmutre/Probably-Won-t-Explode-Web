/** "+12", "−3" (a real minus sign), or "±0", rounded to whole units. */
export function signed(value: number): string {
  const rounded = Math.round(value)
  if (rounded === 0) return '±0'
  return rounded > 0 ? `+${rounded}` : `−${Math.abs(rounded)}`
}

export function whole(value: number): string {
  return Math.round(value).toString()
}

export function percent(share: number): string {
  return `${Math.round(share * 100)}%`
}
