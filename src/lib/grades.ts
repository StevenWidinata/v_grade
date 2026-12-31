import type { Course, Scores, Semester } from './types'

export const GRADE_SCALE = [
  { letter: 'A', min: 90, point: 4 },
  { letter: 'A-', min: 85, point: 3.67 },
  { letter: 'B+', min: 80, point: 3.33 },
  { letter: 'B', min: 75, point: 3 },
  { letter: 'B-', min: 70, point: 2.5 },
  { letter: 'C', min: 65, point: 2 },
  { letter: 'D', min: 50, point: 1 },
  { letter: 'E', min: 0, point: 0 },
] as const

export type Letter = (typeof GRADE_SCALE)[number]['letter']

/** Drops binary floating point noise, so 97.00000000000001 stays 97. */
const clean = (n: number) => Math.round(n * 1e6) / 1e6

export function gradeFor(rounded: number) {
  return GRADE_SCALE.find((g) => rounded >= g.min) ?? GRADE_SCALE[GRADE_SCALE.length - 1]
}

export type CourseResult = {
  /** every: all scores in. some: partly graded. none: nothing entered. */
  status: 'every' | 'some' | 'none'
  filled: number
  /** Points collected so far out of 100. */
  sum: number
  /** Percent of the course that has a score. */
  weightDone: number
  /** Whole-number total (always rounded up, like the campus sheet). Null when nothing is entered. For a partly graded course this is the average so far. */
  rounded: number | null
  letter: Letter | null
  point: number | null
}

export function courseResult(course: Course, scores: Scores): CourseResult {
  let sum = 0
  let weightDone = 0
  let filled = 0
  for (const c of course.components) {
    const s = scores[c.id]
    if (s === undefined) continue
    sum += (c.weight * s) / 100
    weightDone += c.weight
    filled++
  }
  sum = clean(sum)
  weightDone = clean(weightDone)
  if (filled === 0 || weightDone === 0) {
    return { status: 'none', filled, sum, weightDone, rounded: null, letter: null, point: null }
  }
  const done = filled === course.components.length
  const rounded = Math.ceil(done ? sum : clean((sum / weightDone) * 100))
  const { letter, point } = gradeFor(rounded)
  return { status: done ? 'every' : 'some', filled, sum, weightDone, rounded, letter, point }
}

export type Need =
  /** Each score still missing has to be at least this. */
  | { kind: 'score'; score: number }
  /** The target holds even if every missing score is 0. */
  | { kind: 'safe' }
  /** Not even 100 everywhere gets there. best is the highest grade still possible. */
  | { kind: 'out'; best: Letter }

/** The lowest whole score that, on every missing component, still brings the course to this grade. Null when nothing is missing. */
export function scoreNeeded(course: Course, scores: Scores, target: Letter): Need | null {
  const { sum, weightDone, status } = courseResult(course, scores)
  const left = clean(course.components.reduce((n, c) => n + c.weight, 0) - weightDone)
  if (status === 'every' || left <= 0) return null
  const totalWith = (score: number) => Math.ceil(clean(sum + (left * score) / 100))
  const min = GRADE_SCALE.find((g) => g.letter === target)!.min
  if (totalWith(0) >= min) return { kind: 'safe' }
  if (totalWith(100) < min) return { kind: 'out', best: gradeFor(totalWith(100)).letter }
  let score = 1
  while (totalWith(score) < min) score++
  return { kind: 'score', score }
}

export type Average = { value: number | null; scu: number; courses: number }

/**
 * SCU-weighted grade point average.
 * final: only fully graded courses. estimate: also partly graded ones, at their average so far.
 */
export function average(courses: Course[], scores: Scores, mode: 'final' | 'estimate'): Average {
  let points = 0
  let scu = 0
  let count = 0
  for (const course of courses) {
    const r = courseResult(course, scores)
    if (r.point === null || (mode === 'final' && r.status !== 'every')) continue
    points += r.point * course.scu
    scu += course.scu
    count++
  }
  return { value: scu ? clean(points / scu) : null, scu, courses: count }
}

export const allCourses = (semesters: Semester[]) => semesters.flatMap((s) => s.courses)

const two = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const formatGpa = (value: number | null) => (value === null ? '–' : two.format(value))

/** Reads a typed score. Accepts "87", "87.5" and "87,5". */
export function parseScore(text: string): { ok: true; value: number | null } | { ok: false } {
  const t = text.trim().replace(',', '.')
  if (t === '') return { ok: true, value: null }
  if (!/^\d{1,3}(\.\d{0,2})?$/.test(t)) return { ok: false }
  const value = Number(t)
  return value <= 100 ? { ok: true, value } : { ok: false }
}
