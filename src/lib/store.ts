import { useCallback, useEffect, useState } from 'react'
import type { Scores } from './types'

const KEY = 'vgrade.scores.v1'

/** Keeps only finite 0 to 100 numbers, since stored data can be edited or corrupted. */
export function sanitize(raw: unknown): Scores {
  const out: Scores = {}
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  for (const [id, v] of Object.entries(raw)) {
    if (/^[\w-]{1,40}$/.test(id) && typeof v === 'number' && v >= 0 && v <= 100) out[id] = v
  }
  return out
}

function readLocal(): Scores | null {
  try {
    const text = localStorage.getItem(KEY)
    return text === null ? null : sanitize(JSON.parse(text))
  } catch {
    return null
  }
}

export type SaveState = 'idle' | 'saved' | 'failed'

/** Phase 1 storage: this browser. Phase 2 swaps this for the database. */
export function useScores() {
  const [scores, setScores] = useState<Scores | null>(readLocal)
  const [save, setSave] = useState<SaveState>('idle')

  useEffect(() => {
    if (scores !== null) return
    if (!import.meta.env.DEV) {
      setScores({})
      return
    }
    let live = true
    fetch('/__private/scores.json')
      .then((r) => r.json())
      .then((d) => live && setScores((s) => s ?? sanitize(d)))
      .catch(() => live && setScores((s) => s ?? {}))
    return () => {
      live = false
    }
  }, [scores])

  const setScore = useCallback((id: string, value: number | null) => {
    setScores((prev) => {
      const next = { ...prev }
      if (value === null) delete next[id]
      else next[id] = value
      return next
    })
    setSave('idle')
  }, [])

  useEffect(() => {
    if (scores === null) return
    try {
      localStorage.setItem(KEY, JSON.stringify(scores))
      setSave('saved')
    } catch {
      setSave('failed')
    }
  }, [scores])

  return { scores, setScore, save }
}
