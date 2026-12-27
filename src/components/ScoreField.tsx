import { useEffect, useId, useState } from 'react'
import { parseScore } from '../lib/grades'
import type { Component } from '../lib/types'

type Props = { component: Component; courseName: string; value: number | undefined; disabled: boolean; onChange: (value: number | null) => void }

export function ScoreField({ component, courseName, value, disabled, onChange }: Props) {
  const id = useId()
  const [text, setText] = useState(value === undefined ? '' : String(value))
  const parsed = parseScore(text)

  useEffect(() => {
    setText((t) => {
      const p = parseScore(t)
      return p.ok && p.value === (value ?? null) ? t : value === undefined ? '' : String(value)
    })
  }, [value])

  return (
    <div className="score">
      <label htmlFor={id}>
        <span className="sr-only">{courseName}, </span>
        {component.kind === 'Lab' ? `Lab ${component.label.toLowerCase()}` : component.label}
        <span className="weight">{component.weight}%</span>
      </label>
      <input
        id={id}
        name={component.id}
        inputMode="decimal"
        autoComplete="off"
        maxLength={6}
        disabled={disabled}
        value={text}
        aria-invalid={!parsed.ok}
        aria-describedby={parsed.ok ? undefined : `${id}-error`}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          setText(e.target.value)
          const p = parseScore(e.target.value)
          if (p.ok) onChange(p.value)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          const all = [...document.querySelectorAll<HTMLInputElement>('.score input')]
          all[all.indexOf(e.currentTarget) + 1]?.focus()
        }}
      />
      {!parsed.ok && (
        <p className="score-error" id={`${id}-error`} role="alert">
          Use 0 to 100
        </p>
      )}
    </div>
  )
}
