import { useMemo, useState } from 'react'
import { Account } from './components/Account'
import { CourseRow } from './components/CourseRow'
import { TubeHero } from './components/TubeHero'
import curriculum from './data/curriculum.json'
import { allCourses, average, formatGpa, GRADE_SCALE } from './lib/grades'
import { useScores } from './lib/store'
import type { Semester } from './lib/types'

const semesters = curriculum as Semester[]
const courses = allCourses(semesters)
const totalScu = courses.reduce((n, c) => n + c.scu, 0)

type Pick = 'all' | number
const codesFor = (pick: Pick) => (pick === 'all' ? courses : semesters.find((s) => s.number === pick)!.courses).map((c) => c.code)

function semesterFromUrl() {
  const n = Number(new URLSearchParams(location.search).get('semester'))
  return semesters.some((s) => s.number === n) ? n : semesters[semesters.length - 1].number
}

export function App() {
  const store = useScores()
  const { scores, status, setScore, toCopy } = store
  const [pick, setPick] = useState<Pick>('all')
  const [shown, setShown] = useState(() => codesFor('all'))
  const [current, setCurrent] = useState(semesterFromUrl)

  const semester = semesters.find((s) => s.number === current)!
  const ipk = useMemo(() => average(courses, scores, 'final'), [scores])
  const ipkSoFar = useMemo(() => average(courses, scores, 'estimate'), [scores])
  const ips = average(semester.courses, scores, 'final')
  const ipsSoFar = average(semester.courses, scores, 'estimate')
  const semesterScu = semester.courses.reduce((n, c) => n + c.scu, 0)
  const complete = ips.courses === semester.courses.length
  const pending = ipkSoFar.courses > ipk.courses

  const fill = (next: Pick) => {
    setPick(next)
    setShown(codesFor(next))
  }

  const goTo = (n: number) => {
    setCurrent(n)
    const url = new URL(location.href)
    url.searchParams.set('semester', String(n))
    history.replaceState(null, '', url)
  }

  const open = (code: string) => {
    goTo(semesters.find((s) => s.courses.some((c) => c.code === code))!.number)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const row = document.getElementById(code)
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
        row?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
        row?.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true })
      }),
    )
  }

  return (
    <>
      <a className="skip" href="#scores">Skip to scores</a>
      <header className="top">
        <span className="logo" translate="no">vgrade</span>
        <Account user={store.user} save={store.save} status={status} signOut={store.signOut} />
      </header>

      <main>
        <TubeHero courses={courses} shown={shown} scores={scores} totalScu={totalScu} onReset={() => fill(pick)} onOpen={open}>
          <h1>{status === 'loading' ? 'Loading your scores…' : ipk.value === null ? 'Every score in, one IPK out' : `Your IPK is ${formatGpa(ipk.value)}`}</h1>
          <p className="lede">
            {ipk.value === null
              ? 'Squeeze a course out of the tube, click it and type in its assignment, mid and final scores.'
              : `${ipk.courses} of ${courses.length} courses graded, ${ipk.scu} of ${totalScu} SCU.`}
            {ipk.value !== null && pending && ` Counting the scores you have so far in the rest, it heads to ${formatGpa(ipkSoFar.value)}.`}
          </p>
          <div className="segments" role="group" aria-label="Courses in the tube">
            {(['all', ...semesters.map((s) => s.number)] as Pick[]).map((p) => (
              <button key={p} type="button" aria-pressed={pick === p} onClick={() => fill(p)}>
                {p === 'all' ? 'All' : `Semester ${p}`}
              </button>
            ))}
          </div>
        </TubeHero>

        <section className="sheet" id="scores" aria-labelledby="sheet-title">
          <div className="sheet-head">
            <h2 id="sheet-title">Semester {current}</h2>
            <div className="segments" role="group" aria-label="Semester to edit">
              {semesters.map((s) => (
                <button key={s.number} type="button" aria-pressed={current === s.number} aria-label={`Semester ${s.number}`} onClick={() => goTo(s.number)}>
                  {s.number}
                </button>
              ))}
            </div>
            <dl className="figures">
              <div>
                <dt>{complete ? 'IPS' : 'IPS so far'}</dt>
                <dd>{formatGpa(complete ? ips.value : ipsSoFar.value)}</dd>
              </div>
              <div>
                <dt>Fully graded</dt>
                <dd>{ips.courses} of {semester.courses.length}</dd>
              </div>
              <div>
                <dt>SCU</dt>
                <dd>{semesterScu}</dd>
              </div>
            </dl>
          </div>
          {status === 'load-failed' && (
            <div className="notice" role="alert">
              <p>Your scores didn’t load. Check your connection, then try again.</p>
              <button type="button" className="solid" onClick={store.retry}>Try again</button>
            </div>
          )}
          {toCopy && (
            <div className="notice">
              <p>Your account is empty, and this browser has {Object.keys(toCopy).length} scores.</p>
              <button type="button" className="solid" onClick={store.copyToAccount}>Copy them to my account</button>
            </div>
          )}
          {!complete && ipsSoFar.value !== null && (
            <p className="note">Letters in grey are estimates from the scores you have. A course counts toward your IPK once every score is in.</p>
          )}
          <ul className="courses">
            {semester.courses.map((c) => (
              <CourseRow key={c.code} course={c} scores={scores} onScore={setScore} disabled={status !== 'ready'} />
            ))}
          </ul>
        </section>

        <section className="scale" aria-labelledby="scale-title">
          <h2 id="scale-title">How a score becomes a grade</h2>
          <p>Each score is multiplied by its weight and added up. The total is rounded up to a whole number, then matched to this table.</p>
          <table>
            <thead>
              <tr><th scope="col">Grade</th><th scope="col">From</th><th scope="col">Points</th></tr>
            </thead>
            <tbody>
              {GRADE_SCALE.map((g) => (
                <tr key={g.letter}><th scope="row">{g.letter}</th><td>{g.min}</td><td>{formatGpa(g.point)}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </>
  )
}
