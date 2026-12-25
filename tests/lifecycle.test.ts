import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createEmptyState, createSecretaryState } from '../preview/fixtures'
import { VOICE_CONFIG_KEYS } from '../src/voice'

const mockStateRef = { current: createSecretaryState() }
const listeners = new Set<() => void>()

vi.mock('views/create-store', () => ({
  store: {
    getState: () => mockStateRef.current,
    subscribe: (fn: () => void) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  },
  getStore: () => mockStateRef.current,
}))

import { pluginDidLoad, pluginWillUnload } from '../src/lifecycle'

const flushMicrotasks = async () => {
  for (let i = 0; i < 8; i += 1) {
    await Promise.resolve()
  }
}

describe('plugin lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-25T10:30:00.000Z'))
    mockStateRef.current = createSecretaryState()
    listeners.clear()
  })

  afterEach(() => {
    pluginWillUnload()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('preserves existing user custom audio when loading while logged out (Codex R1 #1)', () => {
    mockStateRef.current = createEmptyState()
    const configMap = new Map<string, unknown>([
      ['poi.notify.construction.audio', 'file:///custom/sound.mp3'],
    ])
    const configSet = vi.fn((k: string, v?: unknown) => {
      if (v === undefined) configMap.delete(k)
      else configMap.set(k, v)
    })
    window.config = {
      get: (k, d) => (configMap.has(k) ? (configMap.get(k) as any) : d),
      set: configSet,
    }

    pluginDidLoad()
    expect(configSet).not.toHaveBeenCalled()
    expect(configMap.get('poi.notify.construction.audio')).toBe(
      'file:///custom/sound.mp3',
    )
  })

  it('skips unrelated store ticks (O(1) fast path), handles config->Redux feedback safely, and restores on dispose', async () => {
    const configMap = new Map<string, unknown>([
      ['poi.notify.construction.audio', 'file:///custom/build.mp3'],
    ])
    const configSet = vi.fn((k: string, v?: unknown) => {
      if (v === undefined) configMap.delete(k)
      else configMap.set(k, v)
      // Simulate poi dispatching config changes back through Redux store subscribers.
      for (const listener of listeners) listener()
    })
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, status: 200 } as Response)
    window.config = {
      get: (k, d) => (configMap.has(k) ? (configMap.get(k) as any) : d),
      set: configSet,
    }
    window.fetch = fetchSpy as unknown as typeof fetch

    const disposers: Array<() => unknown> = []
    pluginDidLoad({
      packageName: 'poi-plugin-secretary',
      onDispose: (fn) => disposers.push(fn),
    })

    await flushMicrotasks()
    expect(listeners.size).toBe(1)
    expect(disposers.length).toBe(1)
    expect(fetchSpy).toHaveBeenCalledTimes(VOICE_CONFIG_KEYS.length)

    // Unrelated game tick (new root object, same snapshot fields) does zero extra fetches.
    mockStateRef.current = { ...mockStateRef.current, info: { ...mockStateRef.current.info } }
    for (const listener of listeners) listener()
    await flushMicrotasks()
    expect(fetchSpy).toHaveBeenCalledTimes(VOICE_CONFIG_KEYS.length)

    // Updating flagship triggers re-sync without UI mounted.
    mockStateRef.current = createSecretaryState({ flagshipId: 911 })
    for (const listener of listeners) listener()
    await flushMicrotasks()
    expect(fetchSpy).toHaveBeenCalledTimes(VOICE_CONFIG_KEYS.length * 2)

    // Disposing restores original custom sound once plus clears backup key (safe even if called twice).
    configSet.mockClear()
    disposers[0]()
    disposers[0]()
    expect(listeners.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
    expect(configMap.get('poi.notify.construction.audio')).toBe(
      'file:///custom/build.mp3',
    )
    expect(configSet).toHaveBeenCalledTimes(VOICE_CONFIG_KEYS.length + 1)
  })

  it('is idempotent on repeated pluginDidLoad / pluginWillUnload cycles and completes sync (Codex R2 #5)', async () => {
    const configMap = new Map<string, unknown>()
    window.config = {
      get: (k, d) => (configMap.has(k) ? (configMap.get(k) as any) : d),
      set: (k, v) => {
        if (v == null) configMap.delete(k)
        else configMap.set(k, v)
      },
    }
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(
        (_url: any, init?: RequestInit) =>
          new Promise<Response>((resolve, reject) => {
            if (init?.signal?.aborted) {
              const err = new Error('aborted')
              err.name = 'AbortError'
              reject(err)
              return
            }
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('aborted')
              err.name = 'AbortError'
              reject(err)
            })
            if (fetchSpy.mock.calls.length > VOICE_CONFIG_KEYS.length) {
              resolve({ ok: true, status: 200 } as Response)
            }
          }),
      )
    window.fetch = fetchSpy as unknown as typeof fetch

    pluginDidLoad()
    pluginDidLoad()
    await flushMicrotasks()
    expect(listeners.size).toBe(1)
    expect(String(configMap.get('poi.notify.construction.audio') ?? '')).toContain(
      'kcmockship426',
    )

    pluginWillUnload()
    pluginWillUnload()
    expect(listeners.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })
})
