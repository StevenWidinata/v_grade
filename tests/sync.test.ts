import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type Changes, createSync, type SyncState } from '../src/lib/sync'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function setup(push: (c: Changes) => Promise<void>) {
  const states: SyncState[] = []
  return { states, sync: createSync({ push, onState: (s) => states.push(s), delay: 100 }) }
}

it('sends quick edits as one batch with the last value', async () => {
  const push = vi.fn(async (_: Changes) => {})
  const { sync, states } = setup(push)
  sync.set('a', 8)
  sync.set('a', 85)
  sync.set('b', null)
  await vi.advanceTimersByTimeAsync(100)
  expect(push).toHaveBeenCalledTimes(1)
  expect([...push.mock.calls[0][0]]).toEqual([['a', 85], ['b', null]])
  expect(states.at(-1)).toBe('saved')
  expect(sync.hasUnsaved()).toBe(false)
})

it('retries a failed batch, and a newer edit wins', async () => {
  const sent: [string, number | null][][] = []
  let broken = true
  const { sync, states } = setup(async (c) => {
    if (broken) throw new Error('offline')
    sent.push([...c])
  })
  sync.set('a', 70)
  sync.set('b', 60)
  await vi.advanceTimersByTimeAsync(100)
  expect(states.at(-1)).toBe('failed')
  expect(sync.hasUnsaved()).toBe(true)
  broken = false
  sync.set('a', 90)
  await vi.advanceTimersByTimeAsync(2000)
  expect(sent).toEqual([[['a', 90], ['b', 60]]])
  expect(states.at(-1)).toBe('saved')
})

it('keeps edits made while a save is running', async () => {
  const sent: [string, number | null][][] = []
  const { sync } = setup(async (c) => {
    await new Promise((r) => setTimeout(r, 500))
    sent.push([...c])
  })
  sync.set('a', 1)
  await vi.advanceTimersByTimeAsync(150)
  sync.set('a', 2)
  await vi.advanceTimersByTimeAsync(2000)
  expect(sent).toEqual([[['a', 1]], [['a', 2]]])
  expect(sync.hasUnsaved()).toBe(false)
})
