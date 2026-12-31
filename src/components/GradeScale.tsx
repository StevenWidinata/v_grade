import { type CSSProperties, useState } from 'react'
import { formatGpa, GRADE_SCALE, gradeFor } from '../lib/grades'
import { PasteEdge } from './Flood'

export function GradeScale() {
  const [total, setTotal] = useState(82)
  const grade = gradeFor(total)
  return (
    <section className="scale" aria-labelledby="scale-title">
      <PasteEdge color="var(--cobalt)" />
      <div className="scale-try">
        <h2 id="scale-title">How a score becomes a grade</h2>
        <p>Each score is multiplied by its weight and added up. The total is rounded up to a whole number, then matched to this table.</p>
        <div className="scale-result" aria-hidden="true">
          <strong>{grade.letter}</strong>
          <span>{total} of 100 is worth {formatGpa(grade.point)}</span>
        </div>
        <label htmlFor="total">Drag to try a total</label>
        <input
          id="total"
          name="total"
          type="range"
          min={0}
          max={100}
          value={total}
          autoComplete="off"
          aria-valuetext={`${total}, grade ${grade.letter}, ${formatGpa(grade.point)} points`}
          style={{ '--total': total / 100 } as CSSProperties}
          onChange={(e) => setTotal(Number(e.target.value))}
        />
      </div>
      <table>
        <thead>
          <tr><th scope="col">Grade</th><th scope="col">From</th><th scope="col">Points</th></tr>
        </thead>
        <tbody>
          {GRADE_SCALE.map((g) => (
            <tr key={g.letter} data-match={g === grade ? '' : undefined}>
              <th scope="row">{g.letter}</th><td>{g.min}</td><td>{formatGpa(g.point)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
