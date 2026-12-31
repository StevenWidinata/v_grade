import { useCallback, useEffect, useRef, useState } from 'react'
import { accountsEnabled, loadCourses, loadScores, mayBeSignedIn, onOtherTabSignIn, pushCourses, pushScores, signIn as startSession, signOut as endSession, supabase } from './account'
import { sanitizeCourses, withCourse } from './courses'
import { sanitize } from './sanitize'
import { createSync, type SyncState } from './sync'
import type { CustomCourse, Scores } from './types'

const KEY = 'vgrade.scores.v1'
const COURSES_KEY = 'vgrade.courses.v1'

function readLocal(): Scores | null {
  try {
    const text = localStorage.getItem(KEY)
    return text === null ? null : sanitize(JSON.parse(text))
  } catch {
    return null
  }
}

function readLocalCourses(): CustomCourse[] {
  try {
    return sanitizeCourses(JSON.parse(localStorage.getItem(COURSES_KEY) ?? '[]'))
  } catch {
    return []
  }
}

function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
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

type Queues = { scores: ReturnType<typeof createSync<number>>; courses: ReturnType<typeof createSync<CustomCourse>> }
const SAVED = { scores: 'saved', courses: 'saved' } as const
const hasUnsaved = (q: Queues) => q.scores.hasUnsaved() || q.courses.hasUnsaved()
const flush = (q: Queues) => Promise.all([q.scores.flush(), q.courses.flush()])

/**
 * Scores and added courses, plus where they live. Signed out, they stay in this browser.
 * Signed in, the account is the source of truth and every edit is sent to it.
 */
export function useScores() {
  const [user, setUser] = useState<User | null | undefined>(() => (mayBeSignedIn() ? undefined : null))
  /** Whether to load the auth library and follow the sign-in. */
  const [watching, setWatching] = useState(mayBeSignedIn)
  const [scores, setScores] = useState<Scores>({})
  const [courses, setCourses] = useState<CustomCourse[]>([])
  const [status, setStatus] = useState<Status>('loading')
  const [saves, setSaves] = useState<{ scores: SyncState; courses: SyncState }>(SAVED)
  const save = saves.scores === 'failed' || saves.courses === 'failed' ? 'failed' : saves.scores === 'saving' || saves.courses === 'saving' ? 'saving' : 'saved'
  /** What this browser holds that an empty account could take over. */
  const [toCopy, setToCopy] = useState<{ scores: Scores; courses: CustomCourse[] } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const sync = useRef<Queues | null>(null)
  const userId = user === undefined ? undefined : (user?.id ?? null)

  useEffect(() => (accountsEnabled ? onOtherTabSignIn(() => setWatching(true)) : undefined), [])

  useEffect(() => {
    if (!watching) return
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
      .catch(() => {
        if (!live) return
        setUser(null)
        setWatching(false)
      })
    return () => {
      live = false
      stop()
    }
  }, [watching])

  useEffect(() => {
    if (userId === undefined) return
    let live = true
    setStatus('loading')
    setToCopy(null)
    setSaves(SAVED)

    if (userId === null) {
      loadLocal().then((s) => {
        if (!live) return
        setScores(s)
        setCourses(readLocalCourses())
        setStatus('ready')
      })
      return () => {
        live = false
      }
    }

    setScores({})
    setCourses([])
    const queues: Queues = {
      scores: createSync({ push: (c) => pushScores(userId, c), onState: (s) => live && setSaves((all) => ({ ...all, scores: s })) }),
      courses: createSync<CustomCourse>({ push: (c) => pushCourses(userId, c), onState: (s) => live && setSaves((all) => ({ ...all, courses: s })) }),
    }
    sync.current = queues
    const load = () => Promise.all([loadScores(userId), loadCourses(userId)])
    load()
      .then(async ([remote, remoteCourses]) => {
        const empty = !Object.keys(remote).length && !remoteCourses.length
        const local = empty ? { scores: await loadLocal(), courses: readLocalCourses() } : null
        if (!live) return
        setScores(remote)
        setCourses(remoteCourses)
        setToCopy(local && (Object.keys(local.scores).length || local.courses.length) ? local : null)
        setStatus('ready')
      })
      .catch(() => live && setStatus('load-failed'))

    // Picks up edits made on another device, unless this one still has unsaved edits.
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || hasUnsaved(queues)) return
      try {
        const [remote, remoteCourses] = await load()
        if (!live || hasUnsaved(queues)) return
        setScores(remote)
        setCourses(remoteCourses)
      } catch {
        // Keeps what is on screen. The next edit reports a connection problem.
      }
    }
    const online = () => void flush(queues)
    const warn = (e: BeforeUnloadEvent) => {
      if (hasUnsaved(queues)) e.preventDefault()
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', online)
    window.addEventListener('beforeunload', warn)
    return () => {
      live = false
      queues.scores.stop()
      queues.courses.stop()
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
        if (userId === null) setSaves((all) => ({ ...all, scores: writeLocal(KEY, next) ? 'saved' : 'failed' }))
        return next
      })
      sync.current?.scores.set(id, value)
    },
    [userId],
  )

  const changeCourses = (change: (prev: CustomCourse[]) => CustomCourse[]) =>
    setCourses((prev) => {
      const next = change(prev)
      if (userId === null) setSaves((all) => ({ ...all, courses: writeLocal(COURSES_KEY, next) ? 'saved' : 'failed' }))
      return next
    })
  const saveCourse = (course: CustomCourse) => {
    changeCourses((prev) => withCourse(prev, course))
    sync.current?.courses.set(course.code, course)
  }
  const dropCourse = (code: string) => {
    changeCourses((prev) => prev.filter((c) => c.code !== code))
    sync.current?.courses.set(code, null)
  }

  const copyToAccount = async () => {
    if (!toCopy || !sync.current) return
    // Anything already typed into the account wins over the browser copy.
    const add = Object.entries(toCopy.scores).filter(([id]) => scores[id] === undefined)
    setScores((prev) => ({ ...toCopy.scores, ...prev }))
    for (const [id, v] of add) sync.current.scores.set(id, v)
    toCopy.courses.forEach(saveCourse)
    setToCopy(null)
    await flush(sync.current)
    if (sync.current && !hasUnsaved(sync.current)) {
      writeLocal(KEY, {})
      writeLocal(COURSES_KEY, [])
    }
  }

  const signIn = (email: string, password: string) => {
    setWatching(true)
    return startSession(email, password)
  }

  const signOut = async () => {
    if (sync.current) {
      await flush(sync.current)
      if (hasUnsaved(sync.current)) return false
    }
    await endSession()
    return true
  }

  return { user, scores, courses, status, save, setScore, saveCourse, dropCourse, toCopy, copyToAccount, signIn, signOut, retry: () => setAttempt((n) => n + 1) }
}
