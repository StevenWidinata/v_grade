import { useCallback, useEffect, useRef, useState } from 'react'
import { accountsEnabled, loadScores, pushScores, signOut as endSession, supabase } from './account'
import { sanitize } from './sanitize'
import { createSync, type SyncState } from './sync'
import type { Scores } from './types'

const KEY = 'vgrade.scores.v1'

function readLocal(): Scores | null {
  try {
    const text = localStorage.getItem(KEY)
    return text === null ? null : sanitize(JSON.parse(text))
  } catch {
    return null
  }
}

function writeLocal(scores: Scores) {
  try {
    localStorage.setItem(KEY, JSON.stringify(scores))
    return true
  } catch {
    return false
  }
}

/** This browser's scores. The dev server can also supply the git-ignored private file. */
async function loadLocal(): Promise<Scores> {
  const local = readLocal()
  if (local || !import.meta.env.DEV) return local ?? {}
  try {
    return sanitize(await (await fetch('/__private/scores.json')).json())
  } catch {
    return {}
  }
}

export type User = { id: string; email: string }
export type Status = 'loading' | 'ready' | 'load-failed'

/**
 * Scores plus where they live. Signed out, they stay in this browser.
 * Signed in, the account is the source of truth and every edit is sent to it.
 */
export function useScores() {
  const [user, setUser] = useState<User | null | undefined>(accountsEnabled ? undefined : null)
  const [scores, setScores] = useState<Scores>({})
  const [status, setStatus] = useState<Status>('loading')
  const [save, setSave] = useState<SyncState>('saved')
  /** Scores found in this browser that an empty account could take over. */
  const [toCopy, setToCopy] = useState<Scores | null>(null)
  const [attempt, setAttempt] = useState(0)
  const sync = useRef<ReturnType<typeof createSync> | null>(null)
  const userId = user === undefined ? undefined : (user?.id ?? null)

  useEffect(() => {
    if (!accountsEnabled) return
    let live = true
    let stop = () => {}
    supabase()
      .then((s) => {
        if (!live) return
        const { data } = s.auth.onAuthStateChange((_event, session) => {
          const u = session?.user
          setUser((prev) => (u ? (prev?.id === u.id ? prev : { id: u.id, email: u.email ?? '' }) : null))
        })
        stop = () => data.subscription.unsubscribe()
      })
      .catch(() => live && setUser(null))
    return () => {
      live = false
      stop()
    }
  }, [])

  useEffect(() => {
    if (userId === undefined) return
    let live = true
    setStatus('loading')
    setToCopy(null)
    setSave('saved')

    if (userId === null) {
      loadLocal().then((s) => {
        if (!live) return
        setScores(s)
        setStatus('ready')
      })
      return () => {
        live = false
      }
    }

    setScores({})
    const queue = createSync({ push: (c) => pushScores(userId, c), onState: (s) => live && setSave(s) })
    sync.current = queue
    loadScores(userId)
      .then(async (remote) => {
        const local = Object.keys(remote).length ? {} : await loadLocal()
        if (!live) return
        setScores(remote)
        setToCopy(Object.keys(local).length ? local : null)
        setStatus('ready')
      })
      .catch(() => live && setStatus('load-failed'))

    // Picks up edits made on another device, unless this one still has unsaved edits.
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || queue.hasUnsaved()) return
      try {
        const remote = await loadScores(userId)
        if (live && !queue.hasUnsaved()) setScores(remote)
      } catch {
        // Keeps what is on screen. The next edit reports a connection problem.
      }
    }
    const online = () => void queue.flush()
    const warn = (e: BeforeUnloadEvent) => {
      if (queue.hasUnsaved()) e.preventDefault()
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', online)
    window.addEventListener('beforeunload', warn)
    return () => {
      live = false
      queue.stop()
      sync.current = null
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', online)
      window.removeEventListener('beforeunload', warn)
    }
  }, [userId, attempt])

  const setScore = useCallback(
    (id: string, value: number | null) => {
      setScores((prev) => {
        const next = { ...prev }
        if (value === null) delete next[id]
        else next[id] = value
        if (userId === null) setSave(writeLocal(next) ? 'saved' : 'failed')
        return next
      })
      sync.current?.set(id, value)
    },
    [userId],
  )

  const copyToAccount = async () => {
    if (!toCopy || !sync.current) return
    // Anything already typed into the account wins over the browser copy.
    const add = Object.entries(toCopy).filter(([id]) => scores[id] === undefined)
    setScores((prev) => ({ ...toCopy, ...prev }))
    for (const [id, v] of add) sync.current.set(id, v)
    setToCopy(null)
    await sync.current.flush()
    if (!sync.current?.hasUnsaved()) writeLocal({})
  }

  const signOut = async () => {
    await sync.current?.flush()
    if (sync.current?.hasUnsaved()) return false
    await endSession()
    return true
  }

  return { user, scores, status, save, setScore, toCopy, copyToAccount, signOut, retry: () => setAttempt((n) => n + 1) }
}
