import type { SupabaseClient } from '@supabase/supabase-js'
import { sanitizeCourses } from './courses'
import { sanitize } from './sanitize'
import type { Changes } from './sync'
import type { CustomCourse, Scores } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const accountsEnabled = Boolean(url && key)

let client: Promise<SupabaseClient> | undefined
/** Loaded on demand so the page can draw before the auth library arrives. */
export function supabase() {
  client ??= import('@supabase/supabase-js')
    .then(({ createClient }) => createClient(url!, key!))
    .catch((e) => {
      client = undefined // so the next try downloads it again
      throw e
    })
  return client
}

/** Supabase's own key for a stored sign-in. */
const isSessionKey = (key: string | null) => key !== null && /^sb-.+-auth-token/.test(key)

/** Whether someone may be signed in here. Everyone else never downloads the auth library. */
export function mayBeSignedIn() {
  if (!accountsEnabled) return false
  try {
    return location.hash.includes('access_token=') || Object.keys(localStorage).some(isSessionKey)
  } catch {
    return false
  }
}

/** Calls back when another tab signs in. */
export function onOtherTabSignIn(run: () => void) {
  const listen = (e: StorageEvent) => {
    if (isSessionKey(e.key) && e.newValue) run()
  }
  window.addEventListener('storage', listen)
  return () => window.removeEventListener('storage', listen)
}

export async function loadScores(userId: string): Promise<Scores> {
  const { data, error } = await (await supabase())
    .from('scores')
    .select('component_id, score')
    .eq('user_id', userId)
    .limit(1000)
  if (error) throw error
  return sanitize(Object.fromEntries(data.map((r) => [r.component_id, Number(r.score)])))
}

export async function pushScores(userId: string, changes: Changes) {
  const db = (await supabase()).from('scores')
  const rows = []
  const gone = []
  for (const [component_id, score] of changes) {
    if (score === null) gone.push(component_id)
    else rows.push({ user_id: userId, component_id, score })
  }
  if (rows.length) {
    const { error } = await db.upsert(rows, { onConflict: 'user_id,component_id' })
    if (error) throw error
  }
  if (gone.length) {
    const { error } = await db.delete().eq('user_id', userId).in('component_id', gone)
    if (error) throw error
  }
}

export async function loadCourses(userId: string): Promise<CustomCourse[]> {
  const { data, error } = await (await supabase())
    .from('courses')
    .select('code:id, semester, name, scu, subject, components')
    .eq('user_id', userId)
    .order('created_at')
    .order('id')
    .limit(500)
  if (error) throw error
  return sanitizeCourses(data)
}

export async function pushCourses(userId: string, changes: Changes<CustomCourse>) {
  const db = (await supabase()).from('courses')
  const rows = []
  const gone = []
  for (const [id, course] of changes) {
    if (course === null) gone.push(id)
    else {
      const { semester, name, scu, subject, components } = course
      rows.push({ user_id: userId, id, semester, name, scu, subject, components: components.map((c) => ({ id: c.id, label: c.label, weight: c.weight })) })
    }
  }
  if (rows.length) {
    const { error } = await db.upsert(rows, { onConflict: 'user_id,id' })
    if (error) throw error
  }
  if (gone.length) {
    const { error } = await db.delete().eq('user_id', userId).in('id', gone)
    if (error) throw error
  }
}

/** Returns a message to show, or null when signed in. */
export async function signIn(email: string, password: string): Promise<string | null> {
  try {
    const { error } = await (await supabase()).auth.signInWithPassword({ email, password })
    if (!error) return null
    if (error.code === 'invalid_credentials') return 'That email and password don’t match. Check both and try again.'
    if (error.status === 429) return 'Too many tries. Wait a few minutes, then sign in again.'
  } catch {
    // Falls through to the connection message.
  }
  return 'Can’t reach your account right now. Check your connection, reload the page and try again.'
}

export async function signOut() {
  await (await supabase()).auth.signOut({ scope: 'local' })
}
