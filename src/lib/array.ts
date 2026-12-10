/** Returns a copy of `items` with the item at `from` moved to `to` (clamped to the bounds). */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const copy = [...items]
  if (from < 0 || from >= copy.length) return copy
  const target = Math.min(Math.max(to, 0), copy.length - 1)
  const [item] = copy.splice(from, 1)
  if (item !== undefined) copy.splice(target, 0, item)
  return copy
}
