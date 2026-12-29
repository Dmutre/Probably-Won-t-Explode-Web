/** "+12", "−3" (a real minus sign), or "±0", rounded to whole units or to `digits` decimals. */
export function signed(value: number, digits = 0): string {
  const rounded = Math.abs(value).toFixed(digits)
  if (Number(rounded) === 0) return '±0'
  return value > 0 ? `+${rounded}` : `−${rounded}`
}

export function whole(value: number): string {
  return Math.round(value).toString()
}

export function percent(share: number): string {
  return `${Math.round(share * 100)}%`
}
