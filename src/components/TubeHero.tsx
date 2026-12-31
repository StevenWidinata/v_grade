import { type PointerEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { courseResult } from '../lib/grades'
import { subjectOf } from '../lib/subjects'
import type { TubeScene } from '../lib/tubeScene'
import type { Course, Scores } from '../lib/types'

type Props = {
  courses: Course[]
  /** Codes the tube is filled with. A new array empties the pile and refills it. */
  shown: string[]
  scores: Scores
  totalScu: number
  /** The tube holds a friend's courses: it changes colour and name. */
  friend: boolean
  onReset: () => void
  onOpen: (code: string) => void
  /** Painted behind everything in the hero. */
  background: ReactNode
  children: ReactNode
}

const body = (s: number) => {
  const p = s * 74
  return `M60 76C64 56 78 48 98 44C180 ${40 + p} 300 ${30 + p} 442 18V182C300 ${170 - p} 180 ${160 - p} 98 156C78 152 64 144 60 124Z`
}
const shine = (s: number) => `M104 62C184 ${58 + s * 70} 300 ${50 + s * 70} 424 40`
const shade = (s: number) => {
  const p = s * 74
  return `M62 128C68 146 80 152 98 156C180 ${160 - p} 300 ${170 - p} 442 182V160C300 ${150 - p} 180 ${142 - p} 98 138C82 136 70 134 62 128Z`
}

export function TubeHero({ courses, shown, scores, totalScu, friend, onReset, onOpen, background, children }: Props) {
  const stage = useRef<HTMLElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const tube = useRef<HTMLButtonElement>(null)
  const drops = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const pills = useRef(new Map<string, HTMLElement>())
  const scene = useRef<TubeScene | null>(null)
  const shownRef = useRef(shown)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const [left, setLeft] = useState(shown.length)
  /** The physics did not download. Scores still work without it. */
  const [broken, setBroken] = useState(false)
  shownRef.current = shown
  const coursesRef = useRef(courses)
  coursesRef.current = courses

  const drawTube = useCallback((s: number) => {
    const q = (sel: string) => svg.current?.querySelector(sel)
    svg.current?.querySelectorAll('.tube-body').forEach((el) => el.setAttribute('d', body(s)))
    q('.tube-shine')?.setAttribute('d', shine(s))
    q('.tube-shade')?.setAttribute('d', shade(s))
    q('.tube-label')?.setAttribute('transform', `translate(230 100) scale(${1 + s * 0.05} ${1 - s * 0.5})`)
  }, [])

  /** A few drops of the course's colour fly out with its pill. */
  const splash = useCallback((code: string, x: number, y: number) => {
    const course = coursesRef.current.find((c) => c.code === code)
    if (!course) return
    for (let i = 0; i < 9; i++) {
      const drop = document.createElement('span')
      const size = 7 + Math.random() * 15
      drop.style.cssText = `width:${size}px;height:${size}px;background-color:${subjectOf(course).fill}`
      drops.current?.append(drop)
      const vx = -90 - Math.random() * 330
      const vy = 120 - Math.random() * 420
      // Sampled along a falling arc, t in seconds.
      const path = [0, 0.12, 0.24, 0.36, 0.48, 0.6].map((t) => {
        const at = `translate(${x + vx * t - size / 2}px, ${y + vy * t + 700 * t * t - size / 2}px)`
        return { transform: `${at} scale(${1 - t})`, opacity: t < 0.6 ? 1 : 0 }
      })
      drop.animate(path, { duration: 600 }).onfinish = () => drop.remove()
    }
  }, [])

  useEffect(() => {
    let stop = false
    let cleanup = () => {}
    // The physics comes separately, so the page itself is ready sooner.
    Promise.all([import('../lib/tubeScene'), document.fonts.ready]).then(([{ TubeScene }]) => {
      if (stop || !stage.current || !tube.current || !copy.current) return
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
      const s = new TubeScene({ stage: stage.current, tube: tube.current, copy: copy.current, pills: pills.current, drawTube, splash }, reduced)
      scene.current = s
      tube.current.dataset.ready = ''
      s.load(shownRef.current)

      let timer = 0
      let first = true
      const size = new ResizeObserver(() => {
        if (first) {
          first = false
          return
        }
        clearTimeout(timer)
        timer = window.setTimeout(() => (s.layout() ? s.settleNow() : s.stir()), 150)
      })
      size.observe(stage.current)
      size.observe(copy.current) // more semesters or a longer title push the tube down
      const seen = new IntersectionObserver(([e]) => s.setVisible(e.isIntersecting))
      seen.observe(stage.current)
      cleanup = () => {
        clearTimeout(timer)
        size.disconnect()
        seen.disconnect()
        s.destroy()
        scene.current = null
      }
    }).catch(() => !stop && setBroken(true))
    return () => {
      stop = true
      cleanup()
    }
  }, [drawTube, splash])

  useEffect(() => {
    setLeft(shown.length)
    scene.current?.load(shown)
  }, [shown])

  const at = (e: PointerEvent) => {
    const r = stage.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top] as const
  }

  const endDrag = () => {
    dragged.current = drag.current?.moved ?? false
    drag.current = null
    scene.current?.release()
  }

  return (
    <section className="hero" ref={stage} aria-label="Overview">
      {background}
      <div className="hero-copy" ref={copy}>
        {children}
        <div className="tube-stock">
          <p role="status">{broken ? 'The tube didn’t load. Your scores below still work.' : left > 0 ? `Press the tube. ${left} ${left === 1 ? 'course' : 'courses'} left.` : 'The tube is empty.'}</p>
          {broken && (
            <button type="button" className="solid" onClick={() => location.reload()}>
              Reload
            </button>
          )}
          {left === 0 && (
            <button
              type="button"
              className="solid"
              onClick={() => {
                onReset()
                tube.current?.focus({ preventScroll: true })
              }}
            >
              Reset
            </button>
          )}
          {left < shown.length && (
            <button type="button" className="quiet shake" onClick={() => scene.current?.shake()}>
              Shake
            </button>
          )}
        </div>
      </div>

      <div className="drops" ref={drops} aria-hidden="true" />
      <div className="pile">
        {courses.map((c) => {
          const subject = subjectOf(c)
          const r = courseResult(c, scores)
          const graded = r.status === 'every'
          return (
            <button
              key={c.code}
              type="button"
              className="pill"
              style={{ backgroundColor: subject.fill, color: subject.ink }}
              ref={(el) => {
                if (el) pills.current.set(c.code, el)
                else pills.current.delete(c.code)
              }}
              aria-label={`${c.name}, ${graded ? `grade ${r.letter}` : 'not fully graded'}. Open its scores`}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { x: e.clientX, y: e.clientY, moved: false }
                scene.current?.grabPill(c.code, ...at(e))
              }}
              onPointerMove={(e) => {
                const d = drag.current
                if (!d) return
                if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) d.moved = true
                if (d.moved) scene.current?.moveGrab(...at(e))
              }}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onClick={(e) => {
                if (e.detail !== 0 && dragged.current) return
                onOpen(c.code)
              }}
            >
              <span className="pill-name">{c.name}</span>
              <span className="pill-grade" data-empty={graded ? undefined : ''}>
                {graded ? r.letter : ''}
              </span>
            </button>
          )
        })}
      </div>

      <button
        ref={tube}
        type="button"
        className="tube"
        data-friend={friend ? '' : undefined}
        aria-label={left > 0 ? 'Press the tube to squeeze out one course' : 'The tube is empty'}
        aria-disabled={left === 0 || broken}
        onPointerDown={() => scene.current?.press(true)}
        onPointerUp={() => scene.current?.press(false)}
        onPointerLeave={() => scene.current?.press(false)}
        onPointerCancel={() => scene.current?.press(false)}
        onKeyDown={(e) => {
          // Holding Enter counts as one press.
          if (e.repeat && e.key === 'Enter') e.preventDefault()
        }}
        onClick={() => scene.current && setLeft(scene.current.next())}
      >
        <svg ref={svg} viewBox="0 0 480 200" aria-hidden="true">
          <defs>
            <linearGradient id="paste" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: 'var(--tube-light)' }} />
              <stop offset=".45" style={{ stopColor: 'var(--tube-mid)' }} />
              <stop offset="1" style={{ stopColor: 'var(--tube-dark)' }} />
            </linearGradient>
            <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".3" />
              <stop offset=".4" stopColor="#fff" stopOpacity="0" />
              <stop offset="1" stopColor="#101a6e" stopOpacity=".3" />
            </linearGradient>
            {/* The three semesters, printed as stripes at the full end. */}
            <linearGradient id="stripes" gradientUnits="userSpaceOnUse" x1="378" y1="110" x2="438" y2="90">
              <stop offset="0" stopColor="#ffd12e" stopOpacity="0" />
              <stop offset=".02" stopColor="#ffd12e" />
              <stop offset=".333" stopColor="#ffd12e" />
              <stop offset=".35" stopColor="#54d9ee" />
              <stop offset=".666" stopColor="#54d9ee" />
              <stop offset=".685" stopColor="#5fe0a0" />
              <stop offset="1" stopColor="#5fe0a0" />
            </linearGradient>
            <linearGradient id="cap" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: 'var(--cap-light)' }} />
              <stop offset=".5" style={{ stopColor: 'var(--cap-mid)' }} />
              <stop offset="1" style={{ stopColor: 'var(--cap-dark)' }} />
            </linearGradient>
          </defs>
          <path d="M2 80Q0 100 2 120L42 126V74Z" fill="url(#cap)" />
          <path d="M8 86L40 81" stroke="#fff" strokeOpacity=".55" strokeWidth="4" strokeLinecap="round" />
          <rect x="38" y="66" width="28" height="68" rx="6" fill="url(#cap)" />
          <path d="M46 72V128M54 72V128" stroke="#14195c" strokeOpacity=".3" strokeWidth="2" />
          <path className="tube-body" d={body(0)} fill="url(#paste)" />
          <path className="tube-body" d={body(0)} fill="url(#stripes)" />
          <path className="tube-body" d={body(0)} fill="url(#sheen)" />
          <path className="tube-shade" d={shade(0)} style={{ fill: 'var(--tube-shade)' }} fillOpacity=".35" />
          <path className="tube-shine" d={shine(0)} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="9" strokeLinecap="round" />
          <path d="M438 14H466Q472 14 472 20V180Q472 186 466 186H438Z" style={{ fill: 'var(--tube-dark)' }} />
          <path d="M446 18V182M454 18V182M462 18V182" style={{ stroke: 'var(--tube-shade)' }} strokeOpacity=".6" strokeWidth="2" />
          <g className="tube-label" transform="translate(230 100)">
            <text className="tube-name" textAnchor="middle" y="20">{friend ? 'friend' : 'vgrade'}</text>
            <text className="tube-net" textAnchor="middle" y="46">{friend ? 'Not saved' : `Net ${totalScu} SCU`}</text>
          </g>
        </svg>
      </button>
    </section>
  )
}
