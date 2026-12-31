import { type CSSProperties, type FormEvent, useEffect, useRef, useState } from 'react'
import { MAX_COMPONENTS, MAX_LABEL, MAX_NAME, MAX_SCU, newCourseCode, nextComponentId, weightSum } from '../lib/courses'
import { SUBJECT_CHOICES } from '../lib/subjects'
import type { CustomCourse } from '../lib/types'

type Part = { id: string; label: string; weight: string }
type Props = {
  semester: number
  /** The course to change, or null to add one. */
  course: CustomCourse | null
  onSave: (course: CustomCourse) => void
  onDelete: (course: CustomCourse) => void
  onClose: () => void
}

const USUAL = [['Assignment', '20'], ['Mid exam', '30'], ['Final exam', '50']]
const parseWeight = (text: string) => {
  const t = text.trim().replace(',', '.')
  return /^\d{1,3}(\.\d{1,2})?$/.test(t) && Number(t) > 0 && Number(t) <= 100 ? Number(t) : null
}

export function CourseForm({ semester, course, onSave, onDelete, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const [code] = useState(() => course?.code ?? newCourseCode())
  const [name, setName] = useState(course?.name ?? '')
  const [scu, setScu] = useState(course ? String(course.scu) : '')
  const [subject, setSubject] = useState(course?.subject ?? null)
  const [parts, setParts] = useState<Part[]>(() =>
    course
      ? course.components.map((c) => ({ id: c.id, label: c.label, weight: String(c.weight) }))
      : USUAL.map(([label, weight], i) => ({ id: `${code}-${i + 1}`, label, weight })),
  )
  const used = useRef(new Set(parts.map((p) => p.id)))
  const [tried, setTried] = useState(false)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const choice = SUBJECT_CHOICES.find((s) => s.code === subject) ?? SUBJECT_CHOICES[SUBJECT_CHOICES.length - 1]
  const weights = parts.map((p) => parseWeight(p.weight))
  const sum = weightSum(weights.map((w) => w ?? 0))
  const scuOk = /^\d{1,2}$/.test(scu.trim()) && Number(scu) >= 1 && Number(scu) <= MAX_SCU
  const partsOk = parts.every((p, i) => p.label.trim() && weights[i] !== null)
  const change = (id: string, next: Partial<Part>) => setParts((all) => all.map((p) => (p.id === id ? { ...p, ...next } : p)))

  const add = () => {
    const id = nextComponentId(code, used.current)
    used.current.add(id)
    setParts((all) => [...all, { id, label: '', weight: sum < 100 ? String(weightSum([100, -sum])) : '' }])
    requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>(`[name="label-${id}"]`)?.focus())
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !scuOk || !partsOk || sum !== 100) {
      setTried(true)
      requestAnimationFrame(() => (form.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? form.current?.querySelector<HTMLElement>('.part input[inputmode]'))?.focus())
      return
    }
    onSave({
      code,
      semester: course?.semester ?? semester,
      name: name.trim(),
      scu: Number(scu),
      subject,
      components: parts.map((p, i) => ({ id: p.id, kind: 'Theory', label: p.label.trim(), weight: weights[i]! })),
    })
    dialog.current?.close()
  }

  return (
    <dialog ref={dialog} className="course-form" aria-labelledby="course-form-title" onClose={onClose}>
      <form ref={form} onSubmit={submit} noValidate>
        <h2 id="course-form-title">{course ? 'Edit course' : `Add to semester ${semester}`}</h2>
        <p className="pill-preview" aria-hidden="true" style={{ backgroundColor: choice.fill, color: choice.ink }}>
          <span>{name.trim() || 'New course'}</span>
          <i />
        </p>

        <div className="name-scu">
          <div>
            <label htmlFor="course-name">Course name</label>
            <input id="course-name" name="course-name" autoComplete="off" maxLength={MAX_NAME} value={name} aria-invalid={tried && !name.trim()} aria-describedby="course-name-error" onChange={(e) => setName(e.target.value)} />
            <p className="form-error" id="course-name-error" role="alert">{tried && !name.trim() && 'Enter a name.'}</p>
          </div>
          <div>
            <label htmlFor="course-scu">SCU</label>
            <input id="course-scu" name="course-scu" autoComplete="off" inputMode="numeric" maxLength={2} value={scu} aria-invalid={tried && !scuOk} aria-describedby="course-scu-error" onChange={(e) => setScu(e.target.value)} />
            <p className="form-error" id="course-scu-error" role="alert">{tried && !scuOk && `Use 1 to ${MAX_SCU}.`}</p>
          </div>
        </div>

        <fieldset className="subjects">
          <legend>Subject, which sets its colour</legend>
          {SUBJECT_CHOICES.map((s) => (
            <label key={s.name} style={{ '--fill': s.fill, '--on': s.ink } as CSSProperties}>
              <input type="radio" name="subject" checked={s === choice} onChange={() => setSubject(s.code)} />
              <span>{s.name}</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="parts">
          <legend>Scores and their weights</legend>
          {parts.map((p, i) => (
            <div className="part" key={p.id}>
              <input name={`label-${p.id}`} aria-label={`Name of score ${i + 1}`} autoComplete="off" maxLength={MAX_LABEL} value={p.label} aria-invalid={tried && !p.label.trim()} onChange={(e) => change(p.id, { label: e.target.value })} />
              <span className="percent">
                <input name={`weight-${p.id}`} aria-label={`Weight of score ${i + 1}, in percent`} autoComplete="off" inputMode="decimal" maxLength={6} value={p.weight} aria-invalid={tried && weights[i] === null} onChange={(e) => change(p.id, { weight: e.target.value })} />
                <span aria-hidden="true">%</span>
              </span>
              <button type="button" className="remove" aria-label={`Remove ${p.label.trim() || `score ${i + 1}`}`} disabled={parts.length === 1} onClick={() => setParts((all) => all.filter((x) => x.id !== p.id))}>
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3 13 13M13 3 3 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
              </button>
            </div>
          ))}
          <div className="parts-foot">
            {parts.length < MAX_COMPONENTS && <button type="button" className="quiet" onClick={add}>Add a score</button>}
            <p role="status" data-bad={tried && sum !== 100 ? '' : undefined}>
              {sum === 100 ? 'Adds up to 100%' : sum < 100 ? `${weightSum([100, -sum])}% still to give out` : `${weightSum([sum, -100])}% too much`}
            </p>
          </div>
          <p className="form-error" role="alert">
            {tried && (!partsOk ? 'Give every score a name and a weight above 0.' : sum !== 100 && 'The weights have to add up to 100%.')}
          </p>
        </fieldset>

        <div className="form-actions">
          <button type="submit" className="solid">{course ? 'Save course' : 'Add course'}</button>
          <button type="button" className="quiet" onClick={() => dialog.current?.close()}>Cancel</button>
          {course && (
            <button
              type="button"
              className="quiet delete"
              onClick={() => {
                onDelete(course)
                dialog.current?.close()
              }}
            >
              Delete course
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}
