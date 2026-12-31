import { useId } from 'react'
import { GRADE_SCALE, type Letter, type Need } from '../lib/grades'
import type { Component } from '../lib/types'

type Props = { courseName: string; missing: Component[]; target: Letter | null; need: Need | null; onTarget: (target: Letter | null) => void }

const list = new Intl.ListFormat('en', { type: 'conjunction' })
const nameOf = (c: Component) => (c.kind === 'Lab' ? `Lab ${c.label.toLowerCase()}` : c.label)

/** Pick a grade, see what the scores that are not out yet have to be. */
export function Aim({ courseName, missing, target, need, onTarget }: Props) {
  const id = useId()
  return (
    <div className="aim">
      <label htmlFor={id}>
        Aim for<span className="sr-only"> this grade in {courseName}</span>
      </label>
      <select id={id} value={target ?? ''} onChange={(e) => onTarget((e.target.value || null) as Letter | null)}>
        <option value="">a grade</option>
        {GRADE_SCALE.filter((g) => g.min > 0).map((g) => (
          <option key={g.letter}>{g.letter}</option>
        ))}
      </select>
      <p role="status">
        {need?.kind === 'score' && (
          <>
            You need <strong>{need.score}</strong> {missing.length > 3 ? `on each of the ${missing.length} scores left` : `${missing.length > 1 ? 'each ' : ''}on ${list.format(missing.map(nameOf))}`}
          </>
        )}
        {need?.kind === 'safe' && `${target} is safe, whatever you score on the rest`}
        {need?.kind === 'out' && `${target} is out of reach. The best you can still get is ${need.best}`}
      </p>
    </div>
  )
}
