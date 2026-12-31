import { type CSSProperties, useEffect, useRef } from 'react'
import { isCustom } from '../lib/courses'
import { courseResult, type Letter, scoreNeeded } from '../lib/grades'
import { subjectOf } from '../lib/subjects'
import type { Course, CustomCourse, Scores } from '../lib/types'
import { Aim } from './Aim'
import { ScoreField } from './ScoreField'

type Props = {
  course: Course
  scores: Scores
  disabled: boolean
  target: Letter | null
  onTarget: (target: Letter | null) => void
  onScore: (id: string, value: number | null) => void
  onEdit: (course: CustomCourse) => void
}

export function CourseRow({ course, scores, disabled, target, onTarget, onScore, onEdit }: Props) {
  const r = courseResult(course, scores)
  const subject = subjectOf(course)
  const missing = course.components.filter((c) => scores[c.id] === undefined)
  const need = target && scoreNeeded(course, scores, target)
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
          {isCustom(course) ? course.subject && <span>{subject.name}</span> : <span translate="no">{course.code}</span>}
          <span>{course.scu} SCU</span>
        </p>
        {isCustom(course) && (
          <button type="button" className="edit" disabled={disabled} onClick={() => onEdit(course)}>
            Edit<span className="sr-only"> {course.name}</span>
          </button>
        )}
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
      {!disabled && missing.length > 0 && <Aim courseName={course.name} missing={missing} target={target} need={need} onTarget={onTarget} />}
      {/* One piece per score, as wide as its weight and filled as far as the score. Faint: what the aim still needs. */}
      <div className="course-bar" aria-hidden="true">
        {course.components.map((c) => (
          <i key={c.id} style={{ flexGrow: c.weight }}>
            <b
              data-needed={scores[c.id] === undefined ? '' : undefined}
              style={{ transform: `scaleX(${(scores[c.id] ?? (need?.kind === 'score' ? need.score : 0)) / 100})` }}
            />
          </i>
        ))}
      </div>
    </li>
  )
}
