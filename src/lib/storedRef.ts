import { ref, watch, type Ref } from 'vue'

/**
 * A value kept on this device between visits, limited to a few allowed choices, so that an
 * older or tampered entry falls back to the default.
 */
export function storedChoice<T extends string | number>(
  key: string,
  choices: readonly T[],
  fallback: T,
): Ref<T> {
  let initial = fallback
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (choices.includes(saved as T)) initial = saved as T
  } catch {
    // Keep the default.
  }
  const value = ref(initial) as Ref<T>
  watch(value, (next) => {
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Private browsing may refuse storage: the choice then lasts for this visit only.
    }
  })
  return value
}
