import { useEffect, useMemo, useRef, useState } from 'react'
import { Account } from './components/Account'
import { CourseForm } from './components/CourseForm'
import { CourseRow } from './components/CourseRow'
import { Flood, PasteEdge } from './components/Flood'
import { GradeScale } from './components/GradeScale'
import { TubeHero } from './components/TubeHero'
import curriculum from './data/curriculum.json'
import { LAST_SEMESTER, mergeSemesters } from './lib/courses'
import { flavourOf, MIXED } from './lib/flavours'
import { useFriend } from './lib/friend'
import { allCourses, average, formatGpa, type Letter } from './lib/grades'
import { useScores } from './lib/store'
import type { CustomCourse, Scores, Semester } from './lib/types'

const builtIn = curriculum as Semester[]

type Pick = 'all' | number
const pickColor = (pick: Pick) => (pick === 'all' ? MIXED : flavourOf(pick))

/** ?semester=5 opens semester 5, even when nothing is in it yet. */
function semesterFromUrl() {
  const n = Number(new URLSearchParams(location.search).get('semester'))
  return Number.isInteger(n) && n >= 1 && n <= LAST_SEMESTER ? n : null
}

const countOf = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function App() {
  const store = useScores()
  const friend = useFriend(store.courses)
  const { toCopy } = store
  const { scores, setScore, courses: added, saveCourse, dropCourse } = friend.on ? friend : store
  const status = friend.on ? 'ready' : store.status
  const [pick, setPick] = useState<Pick>('all')
  /** The semester to edit. Null means the latest one. */
  const [opened, setOpened] = useState(semesterFromUrl)
  /** The highest semester someone added this visit, which shows even while it is empty. */
  const [reach, setReach] = useState(opened ?? 0)
  const [form, setForm] = useState<{ course: CustomCourse | null } | null>(null)
  const [deleted, setDeleted] = useState<{ course: CustomCourse; scores: Scores } | null>(null)
  const [aims, setAims] = useState<Record<string, Letter | null>>({})
  const semesters = useMemo(() => mergeSemesters(builtIn, added, reach), [added, reach])
  const courses = useMemo(() => allCourses(semesters), [semesters])
  const totalScu = courses.reduce((n, c) => n + c.scu, 0)
  const current = Math.min(opened ?? semesters.length, semesters.length)
  const codesFor = (which: Pick) => (which === 'all' ? courses : (semesters[which - 1]?.courses ?? [])).map((c) => c.code)
  const [shown, setShown] = useState(() => codesFor('all'))
  const inPick = codesFor(pick).join()
  const pickButton = useRef<HTMLElement>(null)
  const semesterButton = useRef<HTMLElement>(null)

  // The phone's status bar takes the colour at the top of the page.
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', pickColor(pick))
  }, [pick])

  // Refills the tube when a course joins or leaves the picked semester.
  const filled = useRef(inPick)
  useEffect(() => {
    if (filled.current === inPick) return
    filled.current = inPick
    setShown(inPick ? inPick.split(',') : [])
  }, [inPick])

  const semester = semesters[current - 1]
  const ipk = useMemo(() => average(courses, scores, 'final'), [courses, scores])
  const ipkSoFar = useMemo(() => average(courses, scores, 'estimate'), [courses, scores])
  const ips = average(semester.courses, scores, 'final')
  const ipsSoFar = average(semester.courses, scores, 'estimate')
  const semesterScu = semester.courses.reduce((n, c) => n + c.scu, 0)
  const empty = semester.courses.length === 0
  const complete = !empty && ips.courses === semester.courses.length
  const pending = ipkSoFar.courses > ipk.courses

  const fill = (next: Pick) => {
    setPick(next)
    filled.current = codesFor(next).join()
    setShown(codesFor(next))
  }

  const switchTo = (toFriend: boolean) => {
    if (friend.on === toFriend) return
    friend.turn(toFriend)
    setDeleted(null)
    fill(pick)
  }

  const goTo = (n: number) => {
    setOpened(n)
    const url = new URL(location.href)
    url.searchParams.set('semester', String(n))
    history.replaceState(null, '', url)
  }

  const open = (code: string) => {
    semesterButton.current = null
    goTo(semesters.find((s) => s.courses.some((c) => c.code === code))!.number)
    showRow(code)
  }

  const showRow = (code: string) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const row = document.getElementById(code)
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
        row?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
        row?.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true })
        if (!calm) row?.animate({ transform: ['scale(1)', 'scale(1.025)', 'scale(1)'] }, { duration: 350, delay: 350, easing: 'ease-in-out' })
      }),
    )

  const addSemester = () => {
    const n = semesters.length + 1
    setReach(n)
    goTo(n)
  }

  const save = (course: CustomCourse) => {
    const before = form?.course
    saveCourse(course)
    // A removed score takes its value with it.
    for (const c of before?.components ?? []) if (!course.components.some((x) => x.id === c.id) && scores[c.id] !== undefined) setScore(c.id, null)
    setDeleted(null)
    if (!before) showRow(course.code)
  }

  const remove = (course: CustomCourse) => {
    const theirs = course.components.filter((c) => scores[c.id] !== undefined)
    setDeleted({ course, scores: Object.fromEntries(theirs.map((c) => [c.id, scores[c.id]])) })
    setReach((n) => Math.max(n, course.semester))
    for (const c of theirs) setScore(c.id, null)
    dropCourse(course.code)
  }

  const undoRemove = () => {
    if (!deleted) return
    saveCourse(deleted.course)
    for (const [id, v] of Object.entries(deleted.scores)) setScore(id, v)
    setDeleted(null)
  }

  const aimKey = (code: string) => (friend.on ? 'friend ' : '') + code

  return (
    <>
      <a className="skip" href="#scores">Skip to scores</a>
      <header className="top">
        <span className="logo" translate="no">vgrade</span>
        <div className="segments whose" role="group" aria-label="Whose scores">
          <button type="button" aria-pressed={!friend.on} onClick={() => switchTo(false)}>Mine</button>
          <button type="button" aria-pressed={friend.on} onClick={() => switchTo(true)}>A friend’s</button>
        </div>
        <Account user={store.user} save={store.save} status={store.status} signIn={store.signIn} signOut={store.signOut} friend={friend.on} />
      </header>

      <main>
        <TubeHero courses={courses} shown={shown} scores={scores} totalScu={totalScu} friend={friend.on} onReset={() => fill(pick)} onOpen={open} background={<Flood color={pickColor(pick)} from={pickButton} />}>
          <h1>{ipk.value !== null
            ? `${friend.on ? 'Their' : 'Your'} IPK is ${formatGpa(ipk.value)}`
            : friend.on
              ? 'Work out a friend’s IPK'
              : 'Every score in, one IPK out'}</h1>
          <p className="lede">
            {ipk.value === null
              ? friend.on
                ? 'Type in their scores. Nothing here is saved, and your own scores stay as they are.'
                : status === 'loading'
                  ? 'Loading your scores…'
                  : 'Squeeze a course out of the tube, click it and type in its assignment, mid and final scores.'
              : `${ipk.courses} of ${courses.length} courses graded, ${ipk.scu} of ${totalScu} SCU.`}
            {ipk.value !== null && pending && ` Counting the scores you have so far in the rest, it heads to ${formatGpa(ipkSoFar.value)}.`}
          </p>
          <div className="segments" role="group" aria-label="Courses in the tube" data-many={semesters.length > 3 ? '' : undefined}>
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
                {p === 'all' ? 'All' : <><span className="word">Semester </span>{p}</>}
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
              {semesters.length < LAST_SEMESTER && (
                <button type="button" className="plus" aria-label={`Add semester ${semesters.length + 1}`} disabled={status !== 'ready'} onClick={addSemester}>
                  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 2V14M2 8H14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
                </button>
              )}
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
              <p>Your account is empty, and this browser has {[countOf(Object.keys(toCopy.scores).length, 'score'), countOf(toCopy.courses.length, 'added course')].filter((t) => !t.startsWith('0 ')).join(' and ')}.</p>
              <button type="button" className="solid" onClick={store.copyToAccount}>Copy them to my account</button>
            </div>
          )}
          {deleted && (
            <div className="notice" role="status">
              <p>{deleted.course.name} was deleted.</p>
              <button type="button" className="solid" onClick={undoRemove}>Undo</button>
            </div>
          )}
          {!complete && ipsSoFar.value !== null && (
            <p className="note">A letter in an outlined circle is an estimate from the scores you have. A course counts toward the IPK once every score is in.</p>
          )}
          <ul className="courses" key={friend.on ? 'friend' : 'mine'}>
            {semester.courses.map((c) => (
              <CourseRow
                key={c.code}
                course={c}
                scores={scores}
                onScore={setScore}
                disabled={status !== 'ready'}
                target={aims[aimKey(c.code)] ?? null}
                onTarget={(letter) => setAims((all) => ({ ...all, [aimKey(c.code)]: letter }))}
                onEdit={(course) => setForm({ course })}
              />
            ))}
          </ul>
          <div className="add-course">
            {empty && <p>Nothing in semester {current} yet. Add each course with its SCU and the weight of every score.</p>}
            <button type="button" className={empty ? 'solid' : 'quiet'} disabled={status !== 'ready'} onClick={() => setForm({ course: null })}>
              Add a course
            </button>
          </div>
        </section>

        <GradeScale />
      </main>
      {form && <CourseForm semester={current} course={form.course} onSave={save} onDelete={remove} onClose={() => setForm(null)} />}
    </>
  )
}
