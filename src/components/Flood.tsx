import { type RefObject, useLayoutEffect, useRef } from 'react'

type Props = {
  color: string
  /** The control that changed the colour. The new one spreads out from it. */
  from: RefObject<HTMLElement | null>
}

/** A section's background. A new colour floods over the old one. */
export function Flood({ color, from }: Props) {
  const under = useRef<HTMLDivElement>(null)
  const over = useRef<HTMLDivElement>(null)
  const shown = useRef(color)

  useLayoutEffect(() => {
    if (shown.current === color || !under.current || !over.current) return
    under.current.style.backgroundColor = shown.current
    shown.current = color
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const box = over.current.getBoundingClientRect()
    const start = from.current?.getBoundingClientRect()
    const x = start ? start.left + start.width / 2 - box.left : box.width / 2
    const y = start ? start.top + start.height / 2 - box.top : 0
    const reach = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y))
    const flood = over.current.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
      { duration: 550, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
    )
    return () => flood.cancel()
  }, [color, from])

  return (
    <div className="flood" aria-hidden="true">
      <div ref={under} />
      <div ref={over} style={{ backgroundColor: color }} />
    </div>
  )
}

/** The wavy top of a section, like paste piled up on the one above it. Its white rim keeps two sections of one colour apart. */
export function PasteEdge({ color }: { color: string }) {
  return (
    <div className="paste-edge" aria-hidden="true">
      <svg viewBox="0 0 1440 48" preserveAspectRatio="none">
        <path
          style={{ fill: color }}
          d="M-10 60V25C60 7 120 5 190 20S330 40 410 24 540 0 630 8 770 38 860 32 980 6 1070 8 1200 36 1280 30 1390 10 1450 16V60Z"
        />
      </svg>
    </div>
  )
}
