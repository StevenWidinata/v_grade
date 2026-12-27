import type { Scores } from './types'

/** Keeps only 0 to 100 numbers under plausible ids, since stored data can be edited or corrupted. */
export function sanitize(raw: unknown): Scores {
  const out: Scores = {}
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  for (const [id, v] of Object.entries(raw)) {
    if (/^[\w-]{1,40}$/.test(id) && typeof v === 'number' && v >= 0 && v <= 100) out[id] = v
  }
  return out
}
