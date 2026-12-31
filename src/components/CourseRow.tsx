import { type CSSProperties, useEffect, useRef } from 'react'
import { courseResult } from '../lib/grades'
import { subjectOf } from '../lib/subjects'
import type { Course, Scores } from '../lib/types'
import { ScoreField } from './ScoreField'

type Props = { course: Course; scores: Scores; disabled: boolean; onScore: (id: string, value: number | null) => void }

export function CourseRow({ course, scores, disabled, onScore }: Props) {
  const r = courseResult(course, scores)
  const subject = subjectOf(course.code)
  const disc = useRef<HTMLElement>(null)
  const before = useRef(r.letter)

  // The disc pops when typing changes the grade.
  useEffect(() => {
    if (before.current === r.letter) return
    before.current = r.letter
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    disc.current?.animate({ transform: ['scale(0.8)', 'scale(1.12)', 'scale(1)'] }, { duration: 280, easing: 'ease-out' })
  }, [r.letter])

  return (
    <li className="course" id={course.code} style={{ '--fill': subject.fill, '--on': subject.ink } as CSSProperties}>
      <div className="course-head">
        <h3 tabIndex={-1}>{course.name}</h3>
        <p>
          <span translate="no">{course.code}</span>
          <span>{course.scu} SCU</span>
        </p>
      </div>
      <div className="course-scores">
        {course.components.map((c) => (
          <ScoreField key={c.id} component={c} courseName={course.name} value={scores[c.id]} disabled={disabled} onChange={(v) => onScore(c.id, v)} />
        ))}
      </div>
      <div className="course-result" data-status={r.status}>
        <strong ref={disc}>{r.letter ?? '–'}</strong>
        <span>
          {r.status === 'every' && `${r.rounded} of 100`}
          {r.status === 'some' && `${r.rounded} so far`}
          {r.status === 'none' && 'no scores yet'}
        </span>
      </div>
      {/* One piece per score, as wide as its weight and filled as far as the score. */}
      <div className="course-bar" aria-hidden="true">
        {course.components.map((c) => (
          <i key={c.id} style={{ flexGrow: c.weight }}>
            <b style={{ transform: `scaleX(${(scores[c.id] ?? 0) / 100})` }} />
          </i>
        ))}
      </div>
    </li>
  )
}
