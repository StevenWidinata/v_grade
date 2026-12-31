/** Id to its new value. Null means it was removed. */
export type Changes<T = number> = Map<string, T | null>
export type SyncState = 'saving' | 'saved' | 'failed'

type Options<T> = {
  push: (changes: Changes<T>) => Promise<void>
  onState: (state: SyncState) => void
  delay?: number
}

const LONGEST_WAIT = 30_000

/**
 * Collects edits and saves them in batches, one request at a time.
 * A failed batch goes back in the queue and is retried, and a newer edit to the same item wins.
 */
export function createSync<T = number>({ push, onState, delay = 600 }: Options<T>) {
  let pending: Changes<T> = new Map()
  let busy = false
  let stopped = false
  let fails = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const plan = (ms: number) => {
    clearTimeout(timer)
    if (!stopped) timer = setTimeout(flush, ms)
  }

  async function flush() {
    clearTimeout(timer)
    if (busy || stopped || pending.size === 0) return
    busy = true
    const batch = pending
    pending = new Map()
    onState('saving')
    let failed = false
    try {
      await push(batch)
      fails = 0
    } catch {
      failed = true
      fails++
      pending = new Map([...batch, ...pending])
    }
    busy = false
    if (stopped) return
    if (failed) {
      onState('failed')
      plan(Math.min(LONGEST_WAIT, 2000 * 2 ** (fails - 1)))
    } else if (pending.size) plan(delay)
    else onState('saved')
  }

  return {
    set(id: string, value: T | null) {
      pending.set(id, value)
      onState('saving')
      plan(delay)
    },
    flush,
    hasUnsaved: () => busy || pending.size > 0,
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}
