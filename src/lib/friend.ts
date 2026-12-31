import { useCallback, useState } from 'react'
import type { Scores } from './types'

const inUrl = () => new URLSearchParams(location.search).has('friend')

/**
 * A friend's scores. They live in this page's memory only: nothing here may touch
 * localStorage, the account or the network.
 */
export function useFriend() {
  const [on, setOn] = useState(inUrl)
  const [scores, setScores] = useState<Scores>({})
  /** What the last clear removed, until the next edit. */
  const [cleared, setCleared] = useState<Scores | null>(null)

  const turn = (next: boolean) => {
    setOn(next)
    const url = new URL(location.href)
    if (next) url.searchParams.set('friend', '1')
    else url.searchParams.delete('friend')
    history.replaceState(null, '', url)
  }

  const setScore = useCallback((id: string, value: number | null) => {
    setCleared(null)
    setScores((prev) => {
      const next = { ...prev }
      if (value === null) delete next[id]
      else next[id] = value
      return next
    })
  }, [])

  const clear = () => {
    setCleared(scores)
    setScores({})
  }
  const undo = () => {
    if (cleared) setScores(cleared)
    setCleared(null)
  }

  return { on, turn, scores, setScore, clear, undo, cleared: cleared !== null }
}
