import { expect, it } from 'vitest'
import { mergeSemesters, newCourseCode, nextComponentId, sanitizeCourses, weightSum, withCourse } from '../src/lib/courses'
import { courseResult, GRADE_SCALE, scoreNeeded } from '../src/lib/grades'
import type { CustomCourse } from '../src/lib/types'

const make = (over: Partial<CustomCourse> = {}): CustomCourse => ({
  code: 'uabcdefghij', semester: 4, name: 'Software Engineering', scu: 4, subject: 'COMP',
  components: [
    { id: 'uabcdefghij-1', kind: 'Theory', label: 'Assignment', weight: 20 },
    { id: 'uabcdefghij-2', kind: 'Theory', label: 'Mid exam', weight: 30 },
    { id: 'uabcdefghij-3', kind: 'Theory', label: 'Final exam', weight: 50 },
  ],
  ...over,
})
const [A1, MID, FIN] = make().components.map((c) => c.id)

it('works out the score needed on what is left', () => {
  // 20% of 90 + 30% of 80 = 42. The total rounds up, so 84.01 counts as 85 and 85 on the final is enough for A-.
  expect(scoreNeeded(make(), { [A1]: 90, [MID]: 80 }, 'A-')).toEqual({ kind: 'score', score: 85 })
  expect(scoreNeeded(make(), { [A1]: 90, [MID]: 80 }, 'A')).toEqual({ kind: 'score', score: 95 })
  expect(scoreNeeded(make(), {}, 'A')).toEqual({ kind: 'score', score: 90 })
})

it('says when a grade is safe or out of reach', () => {
  expect(scoreNeeded(make(), { [A1]: 100, [FIN]: 100 }, 'B-')).toEqual({ kind: 'safe' })
  expect(scoreNeeded(make(), { [A1]: 0, [MID]: 40 }, 'A')).toEqual({ kind: 'out', best: 'D' })
  expect(scoreNeeded(make(), { [A1]: 1, [MID]: 1, [FIN]: 1 }, 'A')).toBeNull()
})

it('never asks for more or less than the grade really takes', () => {
  const weights = [[33.33, 33.33, 33.34], [7, 28, 65], [12.5, 37.5, 50]]
  for (const w of weights)
    for (let a = 0; a <= 100; a += 7.25)
      for (const { letter, min } of GRADE_SCALE) {
        const c = make({ components: make().components.map((x, i) => ({ ...x, weight: w[i] })) })
        const total = (s: number) => courseResult(c, { [A1]: a, [MID]: s, [FIN]: s }).rounded!
        const need = scoreNeeded(c, { [A1]: a }, letter)!
        if (need.kind === 'score') {
          expect(total(need.score)).toBeGreaterThanOrEqual(min)
          expect(total(need.score - 1)).toBeLessThan(min)
        } else if (need.kind === 'safe') expect(total(0)).toBeGreaterThanOrEqual(min)
        else expect(total(100)).toBeLessThan(min)
      }
})

it('keeps good stored courses and drops broken ones', () => {
  const good = make()
  expect(sanitizeCourses(JSON.parse(JSON.stringify([good])))).toEqual([good])
  const bad = [
    null, 'x', { ...good, code: 'COMP6047001' }, { ...good, name: ' ' }, { ...good, name: 'x'.repeat(81) }, { ...good, scu: 2.5 }, { ...good, semester: 15 },
    { ...good, components: [] }, { ...good, components: good.components.slice(1) },
    { ...good, components: good.components.map((c) => ({ ...c, id: 'COMP6047001-1' })) },
    { ...good, components: good.components.map((c) => ({ ...c, id: A1 })) },
  ]
  expect(sanitizeCourses(bad)).toEqual([])
  expect(sanitizeCourses({ length: 1 })).toEqual([])
  expect(sanitizeCourses([{ ...good, subject: '<b>' }])[0].subject).toBeNull()
})

it('makes ids the database accepts and never reuses one', () => {
  expect(newCourseCode()).toMatch(/^u[a-z0-9]{10}$/)
  expect(nextComponentId('uabcdefghij', [A1, FIN])).toBe('uabcdefghij-4')
  expect(weightSum([33.33, 33.33, 33.34])).toBe(100)
})

it('adds courses and empty semesters after the built-in ones', () => {
  const builtIn = [{ number: 1, courses: [{ code: 'COMP1', name: 'A', scu: 2, components: [] }] }]
  const list = withCourse([make()], make({ code: 'ubbbbbbbbbb', semester: 1 }))
  const merged = mergeSemesters(builtIn, list, 5)
  expect(merged.map((s) => s.courses.length)).toEqual([2, 0, 0, 1, 0])
  expect(withCourse(list, make({ name: 'New' }))[0].name).toBe('New')
})
