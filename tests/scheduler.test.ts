import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_CHECK_INTERVAL_MS, Scheduler } from '../src/scheduler'

describe('Scheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-25T10:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('starts no timers while idle and stops ticking after tasks finish or cancel', () => {
    const scheduler = new Scheduler()
    expect(vi.getTimerCount()).toBe(0)
    expect(scheduler.size).toBe(0)

    const cancel = scheduler.schedule(() => undefined, {
      time: Date.now() + 5000,
    })
    expect(scheduler.size).toBe(1)
    expect(vi.getTimerCount()).toBe(1)

    cancel()
    expect(scheduler.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cancels even an imminent task whose callback timer was already queued (Codex R1 #8)', () => {
    const scheduler = new Scheduler()
    const fn = vi.fn()
    const cancel = scheduler.schedule(fn, Date.now())
    // Due immediately: callback setTimeout(..., 0) is queued in pendingTimers.
    expect(scheduler.size).toBe(1)
    expect(vi.getTimerCount()).toBe(1)

    cancel()
    expect(scheduler.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)

    vi.advanceTimersByTime(1000)
    expect(fn).not.toHaveBeenCalled()
  })

  it('fires a one-shot task once at the scheduled time and stops ticking', () => {
    const scheduler = new Scheduler()
    const calls: number[] = []
    const target = Date.now() + 3000

    scheduler.schedule((time) => calls.push(time), target)
    vi.advanceTimersByTime(2999)
    expect(calls).toEqual([])

    vi.advanceTimersByTime(1)
    vi.advanceTimersByTime(1)
    expect(calls).toEqual([target])
    expect(scheduler.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('uses adaptive coarse checks instead of 1-second polling over an hour', () => {
    const scheduler = new Scheduler()
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    const hourMs = 60 * 60 * 1000
    const fn = vi.fn()

    scheduler.schedule(fn, {
      time: Date.now() + hourMs,
      interval: hourMs,
      allowImmediate: true,
    })

    vi.advanceTimersByTime(hourMs + 10)
    expect(fn).toHaveBeenCalledTimes(1)
    // 30s check interval -> ~121 wakeups instead of 3,600.
    expect(DEFAULT_CHECK_INTERVAL_MS).toBe(30_000)
    expect(setTimeoutSpy.mock.calls.length).toBeLessThanOrEqual(130)
  })

  it('runs hourly interval tasks without bursting after system sleep/wake', () => {
    const scheduler = new Scheduler()
    const calls: number[] = []
    const hourMs = 60 * 60 * 1000
    const start = Date.now() + hourMs

    scheduler.schedule((time) => calls.push(time), {
      time: start,
      interval: hourMs,
      allowImmediate: true,
    })

    // Simulate sleeping past 4 hours and waking up at 14:15.
    vi.setSystemTime(new Date('2026-12-25T14:15:00.000Z'))
    vi.advanceTimersByTime(DEFAULT_CHECK_INTERVAL_MS + 1)

    // Fires only once for the missed wake tick, never 4 times in a burst.
    expect(calls.length).toBe(1)
    expect(calls[0]).toBe(start)

    // Next execution waits until the next hour boundary (15:00).
    vi.advanceTimersByTime(44 * 60 * 1000)
    expect(calls.length).toBe(1)
  })

  it('supports allowImmediate: false by waiting for the next interval boundary', () => {
    const scheduler = new Scheduler()
    const calls: number[] = []
    const hourMs = 60 * 60 * 1000
    const pastStart = Date.now() - 10 * 60 * 1000

    scheduler.schedule((time) => calls.push(time), {
      time: pastStart,
      interval: hourMs,
      allowImmediate: false,
    })

    vi.advanceTimersByTime(5000)
    expect(calls).toEqual([])
    expect(scheduler.size).toBe(1)
  })

  it('cancels queued wake and pending task timers on clear()', () => {
    const scheduler = new Scheduler()
    const fn = vi.fn()
    scheduler.schedule(fn, Date.now() + 500)
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    scheduler.clear()
    expect(scheduler.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)

    vi.advanceTimersByTime(5000)
    expect(fn).not.toHaveBeenCalled()
  })
})
