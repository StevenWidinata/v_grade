import Matter from 'matter-js'

const { Bodies, Body, Composite, Constraint, Engine, Sleeping } = Matter

const STEP = 1000 / 60
const TILT = (24 * Math.PI) / 180
const DIR = { x: -Math.cos(TILT), y: Math.sin(TILT) }
/** Ticks between two pills. */
const GAP = 10
const SOLID = 0x0001
const PILL = 0x0002

type Pill = { id: string; el: HTMLElement; w: number; h: number; body: Matter.Body; age: number }
type Queued = { id: string; at: number }

export type SceneParts = {
  stage: HTMLElement
  tube: HTMLElement
  copy: HTMLElement
  pills: Map<string, HTMLElement>
  /** Redraws the tube for a squeeze amount from 0 (full) to 1 (pinched). */
  drawTube: (squeeze: number) => void
  /** Called when a pill leaves the nozzle on screen. */
  splash: (id: string, x: number, y: number) => void
}

/**
 * Physics for the hero: a tube that squirts one pill per press, which fall, collide and pile up.
 * Runs on its own frame loop outside React and stops completely once everything rests.
 */
export class TubeScene {
  private engine = Engine.create({ enableSleeping: true })
  private walls: Matter.Body[] = []
  private live = new Map<string, Pill>()
  private leaving: Pill[] = []
  private queue: Queued[] = []
  /** Pills still in the tube, and pills already squirted out. */
  private stock: string[] = []
  private ids: string[] = []
  private nextAt = 0
  private tick = 0
  private frame = 0
  private last = 0
  private debt = 0
  private visible = true
  private squeeze = 0
  private squeezeSpeed = 0
  private held = false
  /** True while the physics runs without being shown. */
  private hidden = false
  private nozzle = { x: 0, y: 0 }
  private width = 0
  private grab: Matter.Constraint | null = null

  constructor(private parts: SceneParts, private reduced: boolean) {
    this.layout()
  }

  /** Places the tube and rebuilds the walls. Returns true when the stage width changed. */
  layout() {
    const { stage, tube, copy } = this.parts
    const W = stage.clientWidth
    const H = stage.clientHeight
    const c = { x: copy.offsetLeft, y: copy.offsetTop, w: copy.offsetWidth, h: copy.offsetHeight }
    const narrow = W < 820
    const size = narrow ? Math.min(300, W * 0.66) : Math.min(560, W * 0.37)
    const rise = size * Math.sin(TILT)
    this.nozzle = {
      x: W - size * Math.cos(TILT) * (narrow ? 0.94 : 0.98),
      y: narrow ? c.y + c.h + rise + size * 0.2 : Math.max(88 + size * 0.17 + rise, H * 0.4),
    }
    tube.style.width = `${size}px`
    tube.style.transform = `translate(${this.nozzle.x}px, ${this.nozzle.y}px) translateY(-50%) rotate(${-TILT}rad)`

    Composite.remove(this.engine.world, this.walls)
    const fixed = { isStatic: true, friction: 0.6, collisionFilter: { category: SOLID, mask: PILL } }
    const T = 400
    this.walls = [
      Bodies.rectangle(W / 2, H + T / 2 - 30, W + T * 2, T, fixed),
      Bodies.rectangle(-T / 2 + 8, H / 2 - 500, T, H + 2000, fixed),
      Bodies.rectangle(W + T / 2 - 8, H / 2 - 500, T, H + 2000, fixed),
      Bodies.rectangle(c.x + c.w / 2, c.y + c.h / 2, c.w, c.h, { ...fixed, friction: 0 }),
    ]
    Composite.add(this.engine.world, this.walls)
    const changed = W !== this.width
    this.width = W
    return changed
  }

  /** Lets the current pile fall away and fills the tube with these pills. */
  load(ids: string[]) {
    this.stock = [...ids]
    this.ids = []
    this.queue = []
    for (const p of this.live.values()) {
      Sleeping.set(p.body, false)
      p.body.collisionFilter.mask = 0
      this.leaving.push(p)
    }
    this.live.clear()
    this.release()
    if (this.reduced) this.settleNow()
    else this.wake()
  }

  /** Squirts out the next pill. Returns how many are still in the tube. */
  next() {
    const id = this.stock.shift()
    if (id === undefined) return 0
    this.ids.push(id)
    // Fast presses wait their turn, so a pill has left the nozzle before the next one.
    this.nextAt = Math.max(this.tick + 1, this.nextAt + GAP)
    this.queue.push({ id, at: this.nextAt })
    if (this.reduced) this.finish()
    else this.wake()
    return this.stock.length
  }

  /** Drops every pill that is out again without showing it: after a resize. */
  settleNow() {
    this.clear()
    this.queue = this.ids.map((id, i) => ({ id, at: this.tick + i * GAP }))
    this.finish()
  }

  /** Runs the physics to rest without showing it. */
  private finish() {
    this.hidden = true
    for (let i = 0; i < 900; i++) {
      this.step()
      if (!this.queue.length && this.resting()) break
    }
    this.hidden = false
    this.squeeze = this.squeezeSpeed = 0
    this.draw()
  }

  press(down: boolean) {
    this.held = down && !this.reduced
    this.wake()
  }

  /** Lets the pile settle again after the walls moved. */
  stir() {
    for (const p of this.live.values()) Sleeping.set(p.body, false)
    this.wake()
  }

  /** Tosses every pill that is out up into the air. */
  shake() {
    for (const p of this.live.values()) {
      Sleeping.set(p.body, false)
      Body.setVelocity(p.body, { x: (Math.random() - 0.5) * 14, y: -8 - Math.random() * 10 })
      Body.setAngularVelocity(p.body, (Math.random() - 0.5) * 0.24)
    }
    this.wake()
  }

  setVisible(v: boolean) {
    this.visible = v
    if (v) this.wake()
    else this.sleep()
  }

  grabPill(id: string, x: number, y: number) {
    const p = this.live.get(id)
    if (!p) return
    this.release()
    Sleeping.set(p.body, false)
    const dx = x - p.body.position.x
    const dy = y - p.body.position.y
    this.grab = Constraint.create({ pointA: { x, y }, bodyB: p.body, pointB: { x: dx, y: dy }, length: 0, stiffness: 0.12, damping: 0.1 })
    Composite.add(this.engine.world, this.grab)
    this.wake()
  }

  moveGrab(x: number, y: number) {
    if (!this.grab) return
    this.grab.pointA = { x, y }
    for (const p of this.live.values()) Sleeping.set(p.body, false)
    this.wake()
  }

  release() {
    if (this.grab) Composite.remove(this.engine.world, this.grab)
    this.grab = null
  }

  destroy() {
    this.sleep()
    this.clear()
    Engine.clear(this.engine)
  }

  private clear() {
    this.release()
    for (const p of [...this.live.values(), ...this.leaving]) this.drop(p)
    this.live.clear()
    this.leaving = []
    this.queue = []
  }

  private drop(p: Pill) {
    Composite.remove(this.engine.world, p.body)
    if (this.live.get(p.id) === p || !this.live.has(p.id)) p.el.removeAttribute('data-out')
  }

  private emit(id: string) {
    const el = this.parts.pills.get(id)
    if (!el) return
    const again = this.leaving.findIndex((p) => p.id === id)
    if (again >= 0) this.drop(this.leaving.splice(again, 1)[0])
    const w = el.offsetWidth
    const h = el.offsetHeight
    const reach = Math.min(19, 6 + this.width / 110)
    const speed = reach * (0.62 + Math.random() * 0.38)
    // Starts hidden inside the tube, with its front end at the nozzle.
    const x = this.nozzle.x - DIR.x * w * 0.4
    const y = this.nozzle.y - DIR.y * w * 0.4
    const body = Bodies.rectangle(x, y, w, h, {
      angle: -TILT,
      chamfer: { radius: h / 2 - 0.5 },
      restitution: 0.28,
      friction: 0.35,
      frictionAir: 0.008,
      density: 0.0012,
      sleepThreshold: 40,
      collisionFilter: { category: PILL, mask: 0 },
    })
    Body.setVelocity(body, { x: DIR.x * speed, y: DIR.y * speed })
    Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.05)
    Composite.add(this.engine.world, body)
    this.live.set(id, { id, el, w, h, body, age: 0 })
    this.squeezeSpeed += 0.075
    if (!this.hidden) this.parts.splash(id, this.nozzle.x, this.nozzle.y)
  }

  private step() {
    this.tick++
    while (this.queue.length && this.queue[0].at <= this.tick) this.emit(this.queue.shift()!.id)
    Engine.update(this.engine, STEP)

    const H = this.parts.stage.clientHeight
    for (const p of this.live.values()) {
      p.age++
      // Solid only after it has left the nozzle.
      if (p.age === 9) p.body.collisionFilter.mask = SOLID | PILL
      if (p.body.position.y > H + 300) {
        Body.setPosition(p.body, { x: this.width / 2, y: H - 200 })
        Body.setVelocity(p.body, { x: 0, y: 0 })
      }
    }
    this.leaving = this.leaving.filter((p) => {
      if (p.body.position.y < H + 80) return true
      this.drop(p)
      return false
    })

    const target = this.held ? 0.62 : 0
    this.squeezeSpeed += (target - this.squeeze) * 0.05
    this.squeezeSpeed *= 0.8
    this.squeeze = Math.max(-0.08, Math.min(1, this.squeeze + this.squeezeSpeed))
  }

  private resting() {
    if (this.queue.length || this.leaving.length || this.grab || this.held) return false
    if (Math.abs(this.squeeze) > 0.002 || Math.abs(this.squeezeSpeed) > 0.002) return false
    for (const p of this.live.values()) if (!p.body.isSleeping) return false
    return true
  }

  private draw() {
    for (const p of [...this.leaving, ...this.live.values()]) {
      const { x, y } = p.body.position
      p.el.style.transform = `translate(${x - p.w / 2}px, ${y - p.h / 2}px) rotate(${p.body.angle}rad)`
      if (!p.el.hasAttribute('data-out')) p.el.setAttribute('data-out', '')
    }
    this.parts.drawTube(this.squeeze)
  }

  private wake() {
    if (this.frame || !this.visible) return
    this.last = performance.now()
    this.debt = 0
    this.frame = requestAnimationFrame(this.loop)
  }

  private sleep() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  private loop = (now: number) => {
    this.debt = Math.min(this.debt + now - this.last, STEP * 4)
    this.last = now
    while (this.debt >= STEP) {
      this.step()
      this.debt -= STEP
    }
    this.draw()
    this.frame = this.resting() ? 0 : requestAnimationFrame(this.loop)
  }
}
