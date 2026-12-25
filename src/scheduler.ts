import type { SchedulerOptions } from './types'

export const DEFAULT_CHECK_INTERVAL_MS = 30_000

interface ScheduledTask {
  readonly id: number
  readonly func: (scheduledTime: number) => void
  readonly opts: Required<Pick<SchedulerOptions, 'time' | 'allowImmediate'>> & {
    interval?: number
  }
  next: number
}

// Adaptive, leak-free scheduler that handles system sleep/wake without 1-second
// polling or bursts of missed intervals:
// - Zero timers run while the queue is empty.
// - Sleeps for `min(remaining, checkIntervalMs)` so an hourly task wakes ~120x
//   per hour instead of 3,600x, while still catching OS sleep/wake promptly.
// - Each scheduled task owns its timer entry keyed by task id so `cancel()`
//   cancels even an imminent final-stretch timeout.
export class Scheduler {
  private tasks: ScheduledTask[] = []
  private wakeTimer: ReturnType<typeof setTimeout> | null = null
  private pendingTimers = new Map<number, ReturnType<typeof setTimeout>>()
  private nextId = 1
  private readonly checkIntervalMs: number

  constructor(checkIntervalMs = DEFAULT_CHECK_INTERVAL_MS) {
    this.checkIntervalMs = Math.max(100, checkIntervalMs)
  }

  get size(): number {
    return this.tasks.length + this.pendingTimers.size
  }

  schedule(
    func: (scheduledTime: number) => void,
    rawOpts: number | SchedulerOptions,
  ): () => void {
    const opts = this.parseOptions(rawOpts)
    const now = Date.now()
    const next = this.nextTaskTime(opts, now, opts.allowImmediate)
    if (next === null) return () => undefined

    const task: ScheduledTask = {
      id: this.nextId++,
      func,
      opts,
      next,
    }
    this.pushTask(task)
    this.processDueTasks()
    this.scheduleNextWake()

    return () => {
      this.tasks = this.tasks.filter((item) => item.id !== task.id)
      const pending = this.pendingTimers.get(task.id)
      if (pending !== undefined) {
        clearTimeout(pending)
        this.pendingTimers.delete(task.id)
      }
      this.scheduleNextWake()
    }
  }

  clear(): void {
    this.tasks = []
    this.stopWakeTimer()
    for (const timer of this.pendingTimers.values()) {
      clearTimeout(timer)
    }
    this.pendingTimers.clear()
  }

  private stopWakeTimer(): void {
    if (this.wakeTimer !== null) {
      clearTimeout(this.wakeTimer)
      this.wakeTimer = null
    }
  }

  private scheduleNextWake(): void {
    this.stopWakeTimer()
    if (this.tasks.length === 0) return

    const now = Date.now()
    const remaining = Math.max(0, this.tasks[0].next - now)
    const delay =
      remaining <= this.checkIntervalMs
        ? remaining
        : this.checkIntervalMs

    this.wakeTimer = setTimeout(() => {
      this.wakeTimer = null
      this.processDueTasks()
      this.scheduleNextWake()
    }, delay)
  }

  private parseOptions(
    rawOpts: number | SchedulerOptions,
  ): ScheduledTask['opts'] {
    if (typeof rawOpts === 'number') {
      return { time: rawOpts, allowImmediate: true }
    }
    if (typeof rawOpts !== 'object' || rawOpts === null) {
      throw new Error('Invalid scheduler time option')
    }
    return {
      time: typeof rawOpts.time === 'number' ? rawOpts.time : Date.now(),
      interval: rawOpts.interval,
      allowImmediate: rawOpts.allowImmediate ?? true,
    }
  }

  private nextTaskTime(
    opts: ScheduledTask['opts'],
    now: number,
    allowImmediate: boolean,
  ): number | null {
    if (opts.time > now) return opts.time
    const { interval } = opts
    if (!interval || interval <= 0) {
      return allowImmediate ? opts.time : null
    }
    const nextBeforeNow =
      Math.floor((now - opts.time) / interval) * interval + opts.time
    return allowImmediate ? nextBeforeNow : nextBeforeNow + interval
  }

  private pushTask(task: ScheduledTask): void {
    this.tasks.push(task)
    this.tasks.sort((a, b) => a.next - b.next)
  }

  private processDueTasks(): void {
    const now = Date.now()
    while (this.tasks.length > 0 && this.tasks[0].next <= now) {
      const task = this.tasks.shift()!
      const scheduledTime = task.next

      const existing = this.pendingTimers.get(task.id)
      if (existing !== undefined) {
        clearTimeout(existing)
        this.pendingTimers.delete(task.id)
      }

      const timer = setTimeout(() => {
        this.pendingTimers.delete(task.id)
        task.func(scheduledTime)
      }, 0)
      this.pendingTimers.set(task.id, timer)

      // Advance from max(scheduledTime, now) so waking from sleep fires at most
      // once and skips straight to the next upcoming boundary.
      const next = this.nextTaskTime(
        task.opts,
        Math.max(scheduledTime, now),
        false,
      )
      if (next !== null) {
        this.pushTask({ ...task, next })
      }
    }
  }
}

export const scheduler = new Scheduler()
export default scheduler
