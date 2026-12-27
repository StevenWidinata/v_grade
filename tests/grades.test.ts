import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import curriculum from '../src/data/curriculum.json'
import { allCourses, average, courseResult, formatGpa, gradeFor, parseScore } from '../src/lib/grades'
import { sanitize } from '../src/lib/sanitize'
import type { Course, Scores, Semester } from '../src/lib/types'

const semesters = curriculum as Semester[]
const course = (code: string, scu: number, weights: number[]): Course => ({
  code, name: code, scu,
  components: weights.map((weight, i) => ({ id: `${code}-${i}`, kind: 'Theory', label: 'x', weight })),
})

describe('grade scale', () => {
  it.each([[100, 'A'], [90, 'A'], [89, 'A-'], [85, 'A-'], [84, 'B+'], [80, 'B+'], [79, 'B'], [75, 'B'], [74, 'B-'], [70, 'B-'], [69, 'C'], [65, 'C'], [64, 'D'], [50, 'D'], [49, 'E'], [0, 'E']])('%i is %s', (n, letter) => {
    expect(gradeFor(n).letter).toBe(letter)
  })
})

describe('course result', () => {
  const c = course('T', 2, [30, 40, 30])
  it('rounds up to a whole number', () => {
    expect(courseResult(c, { 'T-0': 89, 'T-1': 89, 'T-2': 90 }).rounded).toBe(90)
  })
  it('does not round up floating point noise', () => {
    expect(courseResult(c, { 'T-0': 100, 'T-1': 94, 'T-2': 98 }).rounded).toBe(97)
  })
  it('treats a typed 0 as a real score and a blank as missing', () => {
    expect(courseResult(c, { 'T-0': 0, 'T-1': 0, 'T-2': 0 })).toMatchObject({ status: 'every', letter: 'E' })
    expect(courseResult(c, {})).toMatchObject({ status: 'none', letter: null })
    expect(courseResult(c, { 'T-0': 95 })).toMatchObject({ status: 'some', rounded: 95, sum: 28.5 })
  })
})

describe('averages', () => {
  const a = course('A', 4, [100])
  const b = course('B', 2, [50, 50])
  it('weights by SCU and leaves unfinished courses out of the final', () => {
    const s: Scores = { 'A-0': 90, 'B-0': 75 }
    expect(average([a, b], s, 'final')).toEqual({ value: 4, scu: 4, courses: 1 })
    expect(average([a, b], s, 'estimate').value).toBeCloseTo(22 / 6, 5)
  })
  it('has no value without scores', () => {
    expect(average([a], {}, 'final').value).toBeNull()
  })
})

describe('input', () => {
  it('parses scores', () => {
    expect(parseScore('87,5')).toEqual({ ok: true, value: 87.5 })
    expect(parseScore(' ')).toEqual({ ok: true, value: null })
    for (const bad of ['101', '-1', 'abc', '1e2', '100.5']) expect(parseScore(bad).ok).toBe(false)
  })
  it('drops bad stored values', () => {
    expect(sanitize({ ok: 90, high: 101, text: '9', nan: NaN })).toEqual({ ok: 90 })
    expect(sanitize([1])).toEqual({})
  })
})

it('every course has weights adding up to 100', () => {
  for (const c of allCourses(semesters)) expect(c.components.reduce((n, k) => n + k.weight, 0)).toBeCloseTo(100, 6)
})

const priv = (f: string) => new URL(`../private/${f}`, import.meta.url)
describe.skipIf(!existsSync(priv('scores.json')) || !existsSync(priv('expected.json')))('matches the Excel file', () => {
  const read = (f: string) => JSON.parse(readFileSync(priv(f), 'utf8'))
  it('course by course and overall', () => {
    const scores: Scores = read('scores.json')
    const expected = read('expected.json')
    for (const c of allCourses(semesters.slice(0, 2))) {
      const r = courseResult(c, scores)
      expect(r.sum).toBeCloseTo(expected[c.code].sum, 6)
      expect([c.code, r.rounded, r.letter]).toEqual([c.code, expected[c.code].round, expected[c.code].grade])
    }
    for (const c of semesters[2].courses) expect(courseResult(c, scores).sum).toBeCloseTo(expected[c.code].sum, 6)
    const gpa = (cs: Course[]) => formatGpa(average(cs, scores, 'final').value)
    expect(semesters.map((s) => gpa(s.courses))).toEqual(expected.ips)
    expect(gpa(allCourses(semesters))).toBe(expected.ipk)
  })
})
