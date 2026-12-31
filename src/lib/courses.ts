import type { Component, Course, CustomCourse, Semester } from './types'

export const LAST_SEMESTER = 14
export const MAX_COMPONENTS = 12
export const MAX_NAME = 80
export const MAX_LABEL = 40
export const MAX_SCU = 12

const letters = 'abcdefghijklmnopqrstuvwxyz0123456789'
export const newCourseCode = () => 'u' + Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => letters[n % 36]).join('')

/** An id no component of this course uses yet, so a removed score's old value never comes back under a new label. */
export function nextComponentId(code: string, used: Iterable<string>) {
  let highest = 0
  for (const id of used) highest = Math.max(highest, Number(id.slice(code.length + 1)) || 0)
  return `${code}-${highest + 1}`
}

export const weightSum = (weights: number[]) => Math.round(weights.reduce((n, w) => n + w, 0) * 100) / 100

const text = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= max
const whole = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= max

function sanitizeComponents(code: string, raw: unknown): Component[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_COMPONENTS) return null
  const seen = new Set<string>()
  for (const c of raw) {
    if (typeof c?.id !== 'string' || !c.id.startsWith(`${code}-`) || !/^[\w-]{1,40}$/.test(c.id) || seen.has(c.id)) return null
    if (!text(c.label, MAX_LABEL) || typeof c.weight !== 'number' || !(c.weight > 0 && c.weight <= 100)) return null
    seen.add(c.id)
  }
  if (weightSum(raw.map((c) => c.weight)) !== 100) return null
  return raw.map((c) => ({ id: c.id, kind: 'Theory', label: c.label, weight: c.weight }))
}

/** Keeps only well-formed courses, since stored data can be edited or corrupted. */
export function sanitizeCourses(raw: unknown): CustomCourse[] {
  if (!Array.isArray(raw)) return []
  const out = new Map<string, CustomCourse>()
  for (const c of raw) {
    if (typeof c !== 'object' || c === null || typeof c.code !== 'string' || !/^u[a-z0-9]{10}$/.test(c.code)) continue
    if (!text(c.name, MAX_NAME) || !whole(c.semester, LAST_SEMESTER) || !whole(c.scu, MAX_SCU)) continue
    const components = sanitizeComponents(c.code, c.components)
    if (!components) continue
    const subject = typeof c.subject === 'string' && /^[A-Z]{4}$/.test(c.subject) ? c.subject : null
    out.set(c.code, { code: c.code, semester: c.semester, name: c.name, scu: c.scu, subject, components })
  }
  return [...out.values()]
}

export const isCustom = (course: Course): course is CustomCourse => 'semester' in course

/** Replaces the course with the same code, or adds it at the end. */
export const withCourse = (list: CustomCourse[], course: CustomCourse) =>
  list.some((c) => c.code === course.code) ? list.map((c) => (c.code === course.code ? course : c)) : [...list, course]

/** The built-in semesters plus people's own courses, with every semester up to `upTo` even when empty. */
export function mergeSemesters(builtIn: Semester[], custom: CustomCourse[], upTo: number): Semester[] {
  const last = Math.max(upTo, ...builtIn.map((s) => s.number), ...custom.map((c) => c.semester))
  return Array.from({ length: last }, (_, i) => ({
    number: i + 1,
    courses: [...(builtIn.find((s) => s.number === i + 1)?.courses ?? []), ...custom.filter((c) => c.semester === i + 1)],
  }))
}
