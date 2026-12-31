import { useEffect, useMemo, useRef, useState } from 'react'
import { Account } from './components/Account'
import { CourseRow } from './components/CourseRow'
import { Flood, PasteEdge } from './components/Flood'
import { GradeScale } from './components/GradeScale'
import { TubeHero } from './components/TubeHero'
import curriculum from './data/curriculum.json'
import { flavourOf, MIXED } from './lib/flavours'
import { useFriend } from './lib/friend'
import { allCourses, average, formatGpa } from './lib/grades'
import { useScores } from './lib/store'
import type { Semester } from './lib/types'

const semesters = curriculum as Semester[]
const courses = allCourses(semesters)
const totalScu = courses.reduce((n, c) => n + c.scu, 0)

type Pick = 'all' | number
const pickColor = (pick: Pick) => (pick === 'all' ? MIXED : flavourOf(pick))
const codesFor = (pick: Pick) => (pick === 'all' ? courses : semesters.find((s) => s.number === pick)!.courses).map((c) => c.code)

function semesterFromUrl() {
  const n = Number(new URLSearchParams(location.search).get('semester'))
  return semesters.some((s) => s.number === n) ? n : semesters[semesters.length - 1].number
}

export function App() {
  const store = useScores()
  const friend = useFriend()
  const { toCopy } = store
  const { scores, setScore } = friend.on ? friend : store
  const status = friend.on ? 'ready' : store.status
  const [pick, setPick] = useState<Pick>('all')
  const [shown, setShown] = useState(() => codesFor('all'))
  const [current, setCurrent] = useState(semesterFromUrl)
  const pickButton = useRef<HTMLElement>(null)
  const semesterButton = useRef<HTMLElement>(null)

  // The phone's status bar takes the colour at the top of the page.
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', pickColor(pick))
  }, [pick])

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

  const switchTo = (toFriend: boolean) => {
    if (friend.on === toFriend) return
    friend.turn(toFriend)
    fill(pick)
  }

  const goTo = (n: number) => {
    setCurrent(n)
    const url = new URL(location.href)
    url.searchParams.set('semester', String(n))
    history.replaceState(null, '', url)
  }

  const open = (code: string) => {
    semesterButton.current = null
    goTo(semesters.find((s) => s.courses.some((c) => c.code === code))!.number)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const row = document.getElementById(code)
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
        row?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
        row?.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true })
        if (!calm) row?.animate({ transform: ['scale(1)', 'scale(1.025)', 'scale(1)'] }, { duration: 350, delay: 350, easing: 'ease-in-out' })
      }),
    )
  }

  return (
    <>
      <a className="skip" href="#scores">Skip to scores</a>
      <header className="top">
        <span className="logo" translate="no">vgrade</span>
        <div className="segments whose" role="group" aria-label="Whose scores">
          <button type="button" aria-pressed={!friend.on} onClick={() => switchTo(false)}>Mine</button>
          <button type="button" aria-pressed={friend.on} onClick={() => switchTo(true)}>A friend’s</button>
        </div>
        <Account user={store.user} save={store.save} status={store.status} signOut={store.signOut} friend={friend.on} />
      </header>

      <main>
        <TubeHero courses={courses} shown={shown} scores={scores} totalScu={totalScu} friend={friend.on} onReset={() => fill(pick)} onOpen={open} background={<Flood color={pickColor(pick)} from={pickButton} />}>
          <h1>{status === 'loading'
            ? 'Loading your scores…'
            : ipk.value !== null
              ? `${friend.on ? 'Their' : 'Your'} IPK is ${formatGpa(ipk.value)}`
              : friend.on
                ? 'Work out a friend’s IPK'
                : 'Every score in, one IPK out'}</h1>
          <p className="lede">
            {ipk.value === null
              ? friend.on
                ? 'Type in their scores. Nothing here is saved, and your own scores stay as they are.'
                : 'Squeeze a course out of the tube, click it and type in its assignment, mid and final scores.'
              : `${ipk.courses} of ${courses.length} courses graded, ${ipk.scu} of ${totalScu} SCU.`}
            {ipk.value !== null && pending && ` Counting the scores you have so far in the rest, it heads to ${formatGpa(ipkSoFar.value)}.`}
          </p>
          <div className="segments" role="group" aria-label="Courses in the tube">
            {(['all', ...semesters.map((s) => s.number)] as Pick[]).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={pick === p}
                style={{ backgroundColor: pickColor(p) }}
                onClick={(e) => {
                  pickButton.current = e.currentTarget
                  fill(p)
                }}
              >
                {p === 'all' ? 'All' : `Semester ${p}`}
              </button>
            ))}
          </div>
        </TubeHero>

        <section className="sheet" id="scores" aria-labelledby="sheet-title">
          <Flood color={flavourOf(current)} from={semesterButton} />
          <PasteEdge color={flavourOf(current)} />
          <div className="sheet-head">
            <h2 id="sheet-title">Semester {current}</h2>
            <div className="segments" role="group" aria-label="Semester to edit">
              {semesters.map((s) => (
                <button
                  key={s.number}
                  type="button"
                  aria-pressed={current === s.number}
                  aria-label={`Semester ${s.number}`}
                  style={{ backgroundColor: flavourOf(s.number) }}
                  onClick={(e) => {
                    semesterButton.current = e.currentTarget
                    goTo(s.number)
                  }}
                >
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
          {friend.on && (
            <div className="notice">
              <p>{friend.cleared ? 'Cleared. Ready for the next friend.' : 'These are a friend’s scores. They stay on this page and are gone when you close or reload it.'}</p>
              {friend.cleared ? (
                <button type="button" className="solid" onClick={friend.undo}>Undo</button>
              ) : (
                Object.keys(scores).length > 0 && <button type="button" className="solid" onClick={friend.clear}>Clear their scores</button>
              )}
            </div>
          )}
          {status === 'load-failed' && (
            <div className="notice" role="alert">
              <p>Your scores didn’t load. Check your connection, then try again.</p>
              <button type="button" className="solid" onClick={store.retry}>Try again</button>
            </div>
          )}
          {!friend.on && toCopy && (
            <div className="notice">
              <p>Your account is empty, and this browser has {Object.keys(toCopy).length} scores.</p>
              <button type="button" className="solid" onClick={store.copyToAccount}>Copy them to my account</button>
            </div>
          )}
          {!complete && ipsSoFar.value !== null && (
            <p className="note">A letter in an outlined circle is an estimate from the scores you have. A course counts toward the IPK once every score is in.</p>
          )}
          <ul className="courses" key={friend.on ? 'friend' : 'mine'}>
            {semester.courses.map((c) => (
              <CourseRow key={c.code} course={c} scores={scores} onScore={setScore} disabled={status !== 'ready'} />
            ))}
          </ul>
        </section>

        <GradeScale />
      </main>
    </>
  )
}
