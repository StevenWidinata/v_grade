import { courseResult } from '../lib/grades'
import { subjectOf } from '../lib/subjects'
import type { Course, Scores } from '../lib/types'
import { ScoreField } from './ScoreField'

type Props = { course: Course; scores: Scores; disabled: boolean; onScore: (id: string, value: number | null) => void }

export function CourseRow({ course, scores, disabled, onScore }: Props) {
  const r = courseResult(course, scores)
  return (
    <li className="course" id={course.code}>
      <div className="course-head">
        <h3 tabIndex={-1}>{course.name}</h3>
        <p>
          <span className="swatch" style={{ backgroundColor: subjectOf(course.code).fill }} aria-hidden="true" />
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
        <strong>{r.letter ?? '–'}</strong>
        <span>
          {r.status === 'every' && `${r.rounded} of 100`}
          {r.status === 'some' && `${r.rounded} so far`}
          {r.status === 'none' && 'no scores yet'}
        </span>
      </div>
    </li>
  )
}
