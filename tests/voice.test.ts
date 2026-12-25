import { afterEach, describe, expect, it, vi } from 'vitest'

import { createSecretaryState } from '../preview/fixtures'
import {
  AUDIO_BACKUP_CONFIG_KEY,
  buildVoiceUrl,
  convertFilename,
  createVoiceSyncManager,
  hasHourlyVoice,
  HOURLY_STALE_TOLERANCE_MS,
  resolveServer,
  SERVERS,
  triggerHourlyNotify,
  VOICE_CONFIG_KEYS,
} from '../src/voice'

// Faithfully models poi's lib/config.ts semantics:
// `config.set(path, null)` and `config.set(path)` store `getDefault(path)`
// (which is `undefined` for all five notification audio keys).
const makePoiConfig = (initial: Record<string, unknown> = {}) => {
  const map = new Map<string, unknown>(Object.entries(initial))
  return {
    map,
    get: <T = any>(key: string, fallback?: T): T => {
      const value = map.get(key)
      return value === undefined ? (fallback as T) : (value as T)
    },
    set: (key: string, value?: unknown) => {
      if (value == null) map.delete(key)
      else map.set(key, value)
    },
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('voice URL and bitmask helpers', () => {
  it('checks the api_voicef hourly voice bitmask (bit 1 = 2) for all values 0..7', () => {
    expect(hasHourlyVoice({ api_voicef: 0 })).toBe(false)
    expect(hasHourlyVoice({ api_voicef: 1 })).toBe(false)
    expect(hasHourlyVoice({ api_voicef: 2 })).toBe(true)
    expect(hasHourlyVoice({ api_voicef: 3 })).toBe(true)
    expect(hasHourlyVoice({ api_voicef: 4 })).toBe(false)
    expect(hasHourlyVoice({ api_voicef: 5 })).toBe(false)
    expect(hasHourlyVoice({ api_voicef: 6 })).toBe(true)
    expect(hasHourlyVoice({ api_voicef: 7 })).toBe(true)
    expect(hasHourlyVoice(undefined)).toBe(false)
    expect(hasHourlyVoice(null)).toBe(false)
  })

  it('computes obfuscated voice filenames and rejects invalid bounds', () => {
    expect(convertFilename(1, 5)).toBe((((1 + 7) * 17 * 7847) % 99173) + 100000)
    expect(convertFilename(0, 5)).toBeNull()
    expect(convertFilename(-3, 5)).toBeNull()
    expect(convertFilename(1, 0)).toBeNull()
    expect(convertFilename(1, 54)).toBeNull()
    expect(convertFilename(1.5, 5)).toBeNull()
  })

  it('builds https voice URLs by default and preserves explicit scheme', () => {
    const fn = convertFilename(426, 5)
    expect(buildVoiceUrl('w01y.kancolle-server.com', 'abcdef', 426, 5)).toBe(
      `https://w01y.kancolle-server.com/kcs/sound/kcabcdef/${fn}.mp3`,
    )
    expect(buildVoiceUrl('http://127.0.0.1:8080/', 'abcdef', 426, 5)).toBe(
      `http://127.0.0.1:8080/kcs/sound/kcabcdef/${fn}.mp3`,
    )
    expect(buildVoiceUrl('', 'abcdef', 426, 5)).toBeNull()
    expect(buildVoiceUrl('w01y.kancolle-server.com', '', 426, 5)).toBeNull()
  })

  it('uses modern kancolle-server.com hosts and prefers store server IP', () => {
    expect(SERVERS.length).toBe(20)
    expect(SERVERS[0]).toBe('w01y.kancolle-server.com')
    expect(SERVERS[19]).toBe('w20h.kancolle-server.com')

    const state = createSecretaryState({ serverIp: 'w09s.kancolle-server.com' })
    expect(resolveServer(state)).toBe('w09s.kancolle-server.com')
    window._serverIp = null
    expect(
      resolveServer(
        createSecretaryState({ serverIp: null }),
        () => 'w05o.kancolle-server.com',
      ),
    ).toBe('w05o.kancolle-server.com')
  })
})

describe('VoiceSyncManager', () => {
  it('uses HEAD-first probing, falls back to GET on 405/501/403, and caches positive outcomes', async () => {
    const cfg = makePoiConfig()
    const cancel = vi.fn(async () => undefined)
    const methods: string[] = []
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      methods.push(method)
      if (method === 'HEAD') {
        return { ok: false, status: 403, body: { cancel } } as unknown as Response
      }
      return { ok: true, status: 200, body: { cancel } } as unknown as Response
    })

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
    })

    const state = createSecretaryState()
    await manager.sync(426, state)
    expect(methods.filter((m) => m === 'HEAD').length).toBe(VOICE_CONFIG_KEYS.length)
    expect(methods.filter((m) => m === 'GET').length).toBe(VOICE_CONFIG_KEYS.length)
    expect(cfg.get('poi.notify.construction.audio')).toContain(
      'https://w01y.kancolle-server.com/kcs/sound/kcmockship426/',
    )

    // Switching away and back hits the positive LRU cache with 0 extra fetches.
    const beforeSwitch = fetchImpl.mock.calls.length
    await manager.sync(9, state)
    const afterShip9 = fetchImpl.mock.calls.length
    expect(afterShip9).toBeGreaterThan(beforeSwitch)

    await manager.sync(426, state)
    expect(fetchImpl.mock.calls.length).toBe(afterShip9)
  })

  it('restores original custom audio after 404 under real poi config.set(key, null) semantics (Codex R2 #1)', async () => {
    const cfg = makePoiConfig({
      'poi.notify.construction.audio': 'file:///custom/build.mp3',
    })
    const fetchImpl = vi.fn(
      async () => ({ ok: false, status: 404 }) as Response,
    )

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable: async () => false,
    })

    await manager.sync(426, createSecretaryState())
    expect(cfg.get('poi.notify.construction.audio')).toBeUndefined()

    manager.restoreConfig()
    expect(cfg.get('poi.notify.construction.audio')).toBe('file:///custom/build.mp3')
    expect(cfg.map.has(AUDIO_BACKUP_CONFIG_KEY)).toBe(false)
  })

  it('preserves original user audio across simulated poi restarts via persisted backup (Codex R2 #2)', async () => {
    const cfg = makePoiConfig({
      'poi.notify.construction.audio': 'file:///custom/build.mp3',
    })
    const fetchImpl = vi.fn(
      async () => ({ ok: true, status: 200 }) as Response,
    )

    // Session 1 syncs and exits WITHOUT calling restoreConfig() (simulating app quit/crash).
    const manager1 = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
    })
    await manager1.sync(426, createSecretaryState())
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')
    expect(cfg.map.has(AUDIO_BACKUP_CONFIG_KEY)).toBe(true)

    // Session 2 starts fresh against the same persisted config, syncs another ship, then unloads.
    const manager2 = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
    })
    await manager2.sync(9, createSecretaryState())
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship9')

    manager2.restoreConfig()
    expect(cfg.get('poi.notify.construction.audio')).toBe('file:///custom/build.mp3')
    expect(cfg.map.has(AUDIO_BACKUP_CONFIG_KEY)).toBe(false)
  })

  it('releases ownership when user manually edits a key mid-session and never overwrites it (Codex R2 #3)', async () => {
    const cfg = makePoiConfig({
      'poi.notify.construction.audio': 'file:///custom/build.mp3',
      'poi.notify.expedition.audio': 'file:///custom/exped.mp3',
    })
    const fetchImpl = vi.fn(
      async () => ({ ok: true, status: 200 }) as Response,
    )

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
    })

    await manager.sync(426, createSecretaryState())
    // User manually changes expedition audio while plugin is active.
    cfg.set('poi.notify.expedition.audio', 'file:///user/override.mp3')

    // Switching ships must NOT clobber the user's manual override!
    await manager.sync(9, createSecretaryState())
    expect(cfg.get('poi.notify.expedition.audio')).toBe('file:///user/override.mp3')
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship9')

    // Unloading restores construction but keeps user's manual expedition override.
    manager.restoreConfig()
    expect(cfg.get('poi.notify.construction.audio')).toBe('file:///custom/build.mp3')
    expect(cfg.get('poi.notify.expedition.audio')).toBe('file:///user/override.mp3')
  })

  it('preserves existing audio during 503 outages and recovers even after fast retries exhaust (Codex R2 #4)', async () => {
    vi.useFakeTimers()
    const cfg = makePoiConfig({
      'poi.notify.construction.audio': 'file:///custom/build.mp3',
    })
    let status = 503
    const fetchImpl = vi.fn(async () => ({ ok: status === 200, status }) as Response)

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getState: () => createSecretaryState(),
      getServer: () => 'w01y.kancolle-server.com',
      retryBaseDelayMs: 100,
      cooldownRetryMs: 500,
      maxRetries: 3,
    })

    await manager.sync(426, createSecretaryState())
    // Keep existing user audio intact during transient failure!
    expect(cfg.get('poi.notify.construction.audio')).toBe('file:///custom/build.mp3')

    // Exhaust all 3 fast retries (100ms, 200ms, then cooldown 500ms).
    await vi.advanceTimersByTimeAsync(100)
    await vi.advanceTimersByTimeAsync(200)
    const callsAfterExhaustion = fetchImpl.mock.calls.length
    expect(callsAfterExhaustion).toBe(VOICE_CONFIG_KEYS.length * 3)

    // Service recovers -> cooldown retry succeeds automatically!
    status = 200
    await vi.advanceTimersByTimeAsync(500)
    expect(fetchImpl.mock.calls.length).toBe(VOICE_CONFIG_KEYS.length * 4)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')
    manager.abort()
  })

  it('checks local media playability before treating 404 as missing (Codex R2 #7)', async () => {
    const cfg = makePoiConfig()
    const fetchImpl = vi.fn(
      async () => ({ ok: false, status: 404 }) as Response,
    )
    const checkMediaPlayable = vi.fn(async () => true)

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable,
    })

    await manager.sync(426, createSecretaryState())
    expect(checkMediaPlayable).toHaveBeenCalledTimes(VOICE_CONFIG_KEYS.length)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')
  })

  it('expires negative cache entries after negativeCacheTtlMs (Codex R2 #6)', async () => {
    vi.useFakeTimers()
    const cfg = makePoiConfig()
    let status = 404
    const fetchImpl = vi.fn(async () => ({ ok: status === 200, status }) as Response)

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable: async () => false,
      negativeCacheTtlMs: 1000,
    })

    const state = createSecretaryState()
    await manager.sync(426, state)
    await manager.sync(9, state)
    const beforeExpire = fetchImpl.mock.calls.length

    status = 200
    await vi.advanceTimersByTimeAsync(1001)
    await manager.sync(426, state)
    expect(fetchImpl.mock.calls.length).toBeGreaterThan(beforeExpire)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')
  })

  it('times out hanging probes so one stuck request cannot block recovery (Codex R2 #9)', async () => {
    vi.useFakeTimers()
    const cfg = makePoiConfig()
    let callNum = 0
    let failFirst = true
    const fetchImpl = vi.fn((_url: string, init?: RequestInit) => {
      callNum += 1
      if (failFirst && callNum === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('aborted')
            err.name = 'AbortError'
            reject(err)
          })
        })
      }
      return Promise.resolve({ ok: true, status: 200 } as Response)
    })

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getState: () => createSecretaryState(),
      getServer: () => 'w01y.kancolle-server.com',
      probeTimeoutMs: 200,
      retryBaseDelayMs: 50,
    })

    const syncPromise = manager.sync(426, createSecretaryState())
    await vi.advanceTimersByTimeAsync(200)
    await syncPromise

    failFirst = false
    await vi.advanceTimersByTimeAsync(50)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')
    manager.abort()
  })

  it('does not deadlock when abort() is called during a pending sync (Codex R2 #5)', async () => {
    const cfg = makePoiConfig()
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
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
          if (fetchImpl.mock.calls.length > VOICE_CONFIG_KEYS.length) {
            resolve({ ok: true, status: 200 } as Response)
          }
        }),
    )

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
    })

    const state = createSecretaryState()
    const first = manager.sync(426, state)
    manager.abort()
    await manager.sync(426, state)
    await first
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')
  })

  it('aborts in-flight requests when switching to an empty/invalid ship target (Codex R1 #4)', async () => {
    const cfg = makePoiConfig()
    const resolvers: Array<(value: Response) => void> = []
    const signals: AbortSignal[] = []
    const fetchImpl = vi.fn((_url: string, init?: RequestInit) => {
      if (init?.signal) signals.push(init.signal)
      return new Promise<Response>((resolve) => {
        resolvers.push(resolve)
      })
    })

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
    })

    const first = manager.sync(426, createSecretaryState())
    await manager.sync(0, { info: { fleets: [], ships: {} }, const: {} })

    for (const sig of signals) expect(sig.aborted).toBe(true)
    for (const resolve of resolvers) resolve({ ok: true, status: 200 } as Response)
    await first

    for (const key of VOICE_CONFIG_KEYS) {
      expect(cfg.map.has(key)).toBe(false)
    }
    expect(manager.getLastKey()).toBeNull()
  })

  it('keeps user manual edits protected across multiple ship switches and 503 retries (Codex R3 P1-1)', async () => {
    vi.useFakeTimers()
    const cfg = makePoiConfig({
      'poi.notify.construction.audio': 'file:///custom/build.mp3',
    })
    let ok = false
    const fetchImpl = vi.fn(async () =>
      ok ? ({ ok: true, status: 200 } as Response) : ({ ok: false, status: 503 } as Response),
    )

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getState: () => createSecretaryState(),
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable: async () => false,
      retryBaseDelayMs: 50,
    })

    // Initial sync fails with 503; user edits audio before retry succeeds.
    await manager.sync(426, createSecretaryState())
    cfg.set('poi.notify.construction.audio', 'file:///user/edited.mp3')
    ok = true
    await vi.advanceTimersByTimeAsync(50)
    expect(cfg.get('poi.notify.construction.audio')).toBe('file:///user/edited.mp3')

    // Subsequent switches to ships 9 and 131 must never re-claim and overwrite it.
    await manager.sync(9, createSecretaryState())
    await manager.sync(131, createSecretaryState())
    expect(cfg.get('poi.notify.construction.audio')).toBe('file:///user/edited.mp3')
    manager.restoreConfig()
    expect(cfg.get('poi.notify.construction.audio')).toBe('file:///user/edited.mp3')
  })

  it('persists backup before overwriting audio so mid-write snapshots still recover (Codex R3 P1-2)', async () => {
    const cfg = makePoiConfig({
      'poi.notify.construction.audio': 'file:///custom/build.mp3',
    })
    let midWriteSnapshot: Record<string, unknown> | null = null
    const origSet = cfg.set
    cfg.set = (key: string, value?: unknown) => {
      origSet(key, value)
      if (
        !midWriteSnapshot &&
        key === 'poi.notify.construction.audio' &&
        typeof value === 'string' &&
        value.includes('kcmockship426')
      ) {
        // Capture snapshot immediately after audio write, before final backup write.
        midWriteSnapshot = Object.fromEntries(
          Array.from(cfg.map.entries()).map(([k, v]) => [k, structuredClone(v)]),
        )
      }
    }

    const manager1 = createVoiceSyncManager({
      fetchImpl: (async () => ({ ok: true, status: 200 }) as Response) as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
    })
    await manager1.sync(426, createSecretaryState())
    expect(midWriteSnapshot).not.toBeNull()

    // New manager starts from the mid-write snapshot and unloads -> original restored!
    const crashCfg = makePoiConfig(midWriteSnapshot!)
    const manager2 = createVoiceSyncManager({
      fetchImpl: (async () => ({ ok: true, status: 200 }) as Response) as typeof fetch,
      getConfig: () => crashCfg,
      getServer: () => 'w01y.kancolle-server.com',
    })
    manager2.restoreConfig()
    expect(crashCfg.get('poi.notify.construction.audio')).toBe('file:///custom/build.mp3')
  })

  it('times out hanging media probes so sync never deadlocks in pending (Codex R3 P1-3)', async () => {
    vi.useFakeTimers()
    const cfg = makePoiConfig()
    let failRemote = true
    const fetchImpl = vi.fn(async () =>
      failRemote
        ? ({ ok: false, status: 404 } as Response)
        : ({ ok: true, status: 200 } as Response),
    )
    const checkMediaPlayable = vi.fn(
      (_url: string, signal: AbortSignal) =>
        new Promise<boolean>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            const err = new Error('aborted')
            err.name = 'AbortError'
            reject(err)
          })
        }),
    )

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getState: () => createSecretaryState(),
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable,
      probeTimeoutMs: 50,
      retryBaseDelayMs: 50,
    })

    const syncPromise = manager.sync(426, createSecretaryState())
    await vi.advanceTimersByTimeAsync(60)
    await syncPromise

    failRemote = false
    await vi.advanceTimersByTimeAsync(60)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')
    manager.abort()
  })

  it('revalidates missing keys after negativeCacheTtlMs and treats GET 405 as transient (Codex R3 P2-1)', async () => {
    vi.useFakeTimers()
    const cfg = makePoiConfig()
    let status = 404
    const fetchImpl = vi.fn(async () => ({ ok: status === 200, status }) as Response)

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable: async () => false,
      negativeCacheTtlMs: 1000,
    })

    const state = createSecretaryState()
    await manager.sync(426, state)
    expect(cfg.get('poi.notify.construction.audio')).toBeUndefined()

    // Same target after TTL expires revalidates and picks up newly available 200.
    status = 200
    await vi.advanceTimersByTimeAsync(1001)
    await manager.sync(426, state)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')

    // GET 405 must be treated as transient (does not overwrite with null/undefined).
    status = 405
    const cfg2 = makePoiConfig({
      'poi.notify.construction.audio': 'file:///custom/build.mp3',
    })
    const mgr2 = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg2,
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable: async () => false,
      retryBaseDelayMs: 5000,
    })
    await mgr2.sync(9, state)
    expect(cfg2.get('poi.notify.construction.audio')).toBe('file:///custom/build.mp3')
    mgr2.abort()
  })

  it('checks local media on 503 and reverts previous ship URL when switching to failing ship (Codex R3 P2-2)', async () => {
    const cfg = makePoiConfig({
      'poi.notify.construction.audio': 'file:///custom/build.mp3',
    })
    let shipStatus = 200
    const fetchImpl = vi.fn(async () => ({ ok: shipStatus === 200, status: shipStatus }) as Response)
    let localPlayable = false
    const checkMediaPlayable = vi.fn(async () => localPlayable)

    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable,
      retryBaseDelayMs: 5000,
    })

    const state = createSecretaryState()
    await manager.sync(426, state)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')

    // Switch to ship 9 with remote 503 and no local audio -> reverts to custom, NOT ship 426!
    shipStatus = 503
    localPlayable = false
    await manager.sync(9, state)
    expect(checkMediaPlayable).toHaveBeenCalled()
    expect(cfg.get('poi.notify.construction.audio')).toBe('file:///custom/build.mp3')

    // Switch to ship 131 with remote 503 but locally playable -> uses ship 131 URL!
    localPlayable = true
    await manager.sync(131, state)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship131')
    manager.abort()
  })

  it('recovers cleanly after a restart rollback without losing ownership (Codex R4 P1)', async () => {
    vi.useFakeTimers()
    const cfg = makePoiConfig({
      'poi.notify.construction.audio': 'file:///custom/build.mp3',
    })
    const state = createSecretaryState()

    // Session 1 syncs ship 426 and exits without unload (backup persists).
    const mgr1 = createVoiceSyncManager({
      fetchImpl: (async () => ({ ok: true, status: 200 }) as Response) as typeof fetch,
      getConfig: () => cfg,
      getState: () => state,
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable: async () => false,
    })
    await mgr1.sync(426, state)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')

    // Session 2 starts from persisted config+backup, switches to ship 9 with 503 (reverts),
    // then recovers on retry and switches to ship 131 -> must still own and sync!
    let status = 503
    const mgr2 = createVoiceSyncManager({
      fetchImpl: (async () => ({ ok: status === 200, status }) as Response) as typeof fetch,
      getConfig: () => cfg,
      getState: () => state,
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable: async () => false,
      retryBaseDelayMs: 50,
    })
    await mgr2.sync(9, state)
    expect(cfg.get('poi.notify.construction.audio')).toBe('file:///custom/build.mp3')

    status = 200
    await vi.advanceTimersByTimeAsync(50)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship9')

    await mgr2.sync(131, state)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship131')
    mgr2.abort()
  })

  it('automatically revalidates missing keys after negativeCacheTtlMs and aborts timed-out media probes (Codex R4 P2/P3)', async () => {
    vi.useFakeTimers()
    const cfg = makePoiConfig()
    const state = createSecretaryState()
    let status = 404
    const abortedSignals: boolean[] = []

    const manager = createVoiceSyncManager({
      fetchImpl: (async () => ({ ok: status === 200, status }) as Response) as typeof fetch,
      getConfig: () => cfg,
      getState: () => state,
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable: (_url, signal) =>
        new Promise<boolean>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            abortedSignals.push(true)
            const err = new Error('aborted')
            err.name = 'AbortError'
            reject(err)
          })
        }),
      probeTimeoutMs: 50,
      retryBaseDelayMs: 200,
      negativeCacheTtlMs: 200,
    })

    // First sync gets 404 + hanging media probe -> aborts media probe on timeout.
    const first = manager.sync(426, state)
    await vi.advanceTimersByTimeAsync(60)
    await first
    expect(abortedSignals.length).toBe(VOICE_CONFIG_KEYS.length)

    // Remote recovers to 200 -> scheduled retry recovers automatically.
    status = 200
    await vi.advanceTimersByTimeAsync(200)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')
    manager.abort()
  })

  it('automatically revalidates definitive 404 targets when negativeCacheTtlMs expires (Codex R4 P2)', async () => {
    vi.useFakeTimers()
    const cfg = makePoiConfig()
    const state = createSecretaryState()
    let status = 404

    const manager = createVoiceSyncManager({
      fetchImpl: (async () => ({ ok: status === 200, status }) as Response) as typeof fetch,
      getConfig: () => cfg,
      getState: () => state,
      getServer: () => 'w01y.kancolle-server.com',
      checkMediaPlayable: async () => false,
      negativeCacheTtlMs: 100,
    })

    await manager.sync(426, state)
    expect(cfg.get('poi.notify.construction.audio')).toBeUndefined()

    // Server recovers without any Redux tick or manual sync call -> auto-revalidates!
    status = 200
    await vi.advanceTimersByTimeAsync(101)
    expect(cfg.get('poi.notify.construction.audio')).toContain('kcmockship426')
    manager.abort()
  })

  it('uses a single sticky fallback server when server info is missing (Codex R1 #2)', async () => {
    const cfg = makePoiConfig()
    window._serverIp = null
    let calls = 0
    const randomSpy = vi
      .spyOn(Math, 'random')
      .mockImplementation(() => ((calls++ % 5) * 0.19) % 1)

    const fetchImpl = vi.fn(
      async () => ({ ok: true, status: 200 }) as Response,
    )
    const manager = createVoiceSyncManager({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getConfig: () => cfg,
    })

    const state = createSecretaryState({ serverIp: null })
    for (let i = 0; i < 10; i += 1) {
      await manager.sync(426, state)
    }
    expect(fetchImpl).toHaveBeenCalledTimes(VOICE_CONFIG_KEYS.length)
    randomSpy.mockRestore()
  })
})

describe('triggerHourlyNotify', () => {
  it('requires muted, enabled, and non-stale scheduled time for automatic chimes (Codex R1 #6)', () => {
    vi.useFakeTimers()
    const baseTime = new Date('2026-12-25T15:00:00.000').getTime()
    vi.setSystemTime(baseTime)
    const notify = vi.fn()

    expect(
      triggerHourlyNotify({
        time: baseTime,
        notify,
        state: createSecretaryState({
          muted: false,
          pluginConfig: { hourly_voice_enable: true },
        }),
      }),
    ).toBe(false)

    expect(
      triggerHourlyNotify({
        time: baseTime,
        notify,
        state: createSecretaryState({
          muted: true,
          pluginConfig: { hourly_voice_enable: false },
        }),
      }),
    ).toBe(false)

    expect(
      triggerHourlyNotify({
        time: baseTime,
        notify,
        state: createSecretaryState({
          muted: true,
          pluginConfig: { hourly_voice_enable: true },
        }),
      }),
    ).toBe(true)
    expect(notify).toHaveBeenCalledTimes(1)
    expect(notify.mock.calls[0][1].audio).toBe(
      `https://w01y.kancolle-server.com/kcs/sound/kcmockship426/${convertFilename(426, 45)}.mp3`,
    )

    vi.setSystemTime(baseTime + HOURLY_STALE_TOLERANCE_MS + 1)
    expect(
      triggerHourlyNotify({
        time: baseTime,
        notify,
        state: createSecretaryState({
          muted: true,
          pluginConfig: { hourly_voice_enable: true },
        }),
      }),
    ).toBe(false)
    expect(notify).toHaveBeenCalledTimes(1)
  })

  it('bypasses mute/enable/stale gates when force is true, but still checks api_voicef bit 2', () => {
    const notify = vi.fn()
    const time = new Date('2026-12-25T09:00:00.000').getTime()

    expect(
      triggerHourlyNotify({
        time,
        force: true,
        notify,
        state: createSecretaryState({
          muted: false,
          pluginConfig: { ship: 426, hourly_voice_enable: false },
        }),
      }),
    ).toBe(true)
    expect(notify).toHaveBeenCalledTimes(1)

    expect(
      triggerHourlyNotify({
        time,
        force: true,
        notify,
        state: createSecretaryState({
          muted: true,
          pluginConfig: { ship: 195, hourly_voice_enable: true },
        }),
      }),
    ).toBe(false)
    expect(notify).toHaveBeenCalledTimes(1)
  })
})
