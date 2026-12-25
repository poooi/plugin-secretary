import type { APIMstShip } from 'kcsapi/api_start2/getData/response'
import type { IState } from 'views/utils/selectors'

import type { HourlyNotifyOptions, VoiceConfigKey } from './types'

// Modern KanColle content server hostnames (matching poi assets/data/server.json).
export const SERVERS: readonly string[] = [
  'w01y.kancolle-server.com',
  'w02k.kancolle-server.com',
  'w03s.kancolle-server.com',
  'w04m.kancolle-server.com',
  'w05o.kancolle-server.com',
  'w06t.kancolle-server.com',
  'w07l.kancolle-server.com',
  'w08r.kancolle-server.com',
  'w09s.kancolle-server.com',
  'w10b.kancolle-server.com',
  'w11t.kancolle-server.com',
  'w12p.kancolle-server.com',
  'w13b.kancolle-server.com',
  'w14h.kancolle-server.com',
  'w15p.kancolle-server.com',
  'w16s.kancolle-server.com',
  'w17k.kancolle-server.com',
  'w18i.kancolle-server.com',
  'w19s.kancolle-server.com',
  'w20h.kancolle-server.com',
]

export const NOTIFICATION_VOICE_CONFIG: Readonly<Record<VoiceConfigKey, number>> = {
  'poi.notify.construction.audio': 5,
  'poi.notify.expedition.audio': 7,
  'poi.notify.repair.audio': 26,
  'poi.notify.morale.audio': 27,
  'plugin.prophet.notify.damagedAudio': 21,
}

export const VOICE_CONFIG_KEYS = Object.keys(
  NOTIFICATION_VOICE_CONFIG,
) as VoiceConfigKey[]

export const AUDIO_BACKUP_CONFIG_KEY = 'plugin.secretary.audioBackup'

// vcKey extracted from Core.swf/common.util.SoundUtil.
export const VC_KEY: readonly number[] = [
  604825, 607300, 613847, 615318, 624009, 631856, 635451, 637218, 640529,
  643036, 652687, 658008, 662481, 669598, 675545, 685034, 687703, 696444,
  702593, 703894, 711191, 714166, 720579, 728970, 738675, 740918, 743009,
  747240, 750347, 759846, 764051, 770064, 773457, 779858, 786843, 790526,
  799973, 803260, 808441, 816028, 825381, 827516, 832463, 837868, 843091,
  852548, 858315, 867580, 875771, 879698, 882759, 885564, 888837, 896168,
]

// Maximum age of a scheduled hourly notification before it is skipped as stale
// (e.g. after waking from sleep hours past the scheduled top of the hour).
export const HOURLY_STALE_TOLERANCE_MS = 2 * 60 * 1000

const MAX_CACHE_ENTRIES = 500
const POSITIVE_CACHE_TTL_MS = 60 * 60 * 1000
const NEGATIVE_CACHE_TTL_MS = 2 * 60 * 1000
const MAX_RETRY_ATTEMPTS = 3
const RETRY_BASE_DELAY_MS = 5_000
const COOLDOWN_RETRY_MS = 5 * 60 * 1000
const DEFAULT_PROBE_TIMEOUT_MS = 10_000

// In KanColle api_mst_ship, api_voicef is a bitmask:
// bit 0 (1): idle voice, bit 1 (2): hourly voice, bit 2 (4): special idle voice.
export const hasHourlyVoice = (
  ship: Pick<APIMstShip, 'api_voicef'> | { api_voicef?: number } | undefined | null,
): boolean =>
  Boolean(
    ship &&
      typeof ship.api_voicef === 'number' &&
      Number.isFinite(ship.api_voicef) &&
      (ship.api_voicef & 2) !== 0,
  )

export const convertFilename = (
  shipId: number,
  voiceId: number,
): number | null => {
  if (
    !Number.isInteger(shipId) ||
    shipId <= 0 ||
    !Number.isInteger(voiceId) ||
    voiceId < 1 ||
    voiceId >= VC_KEY.length
  ) {
    return null
  }
  const value =
    (((shipId + 7) * 17 * (VC_KEY[voiceId] - VC_KEY[voiceId - 1])) % 99173) +
    100000
  return Number.isFinite(value) ? value : null
}

export const buildVoiceUrl = (
  server: string | null | undefined,
  shipFilename: string | null | undefined,
  shipId: number,
  voiceId: number,
): string | null => {
  const trimmedServer = (server ?? '').trim().replace(/\/+$/, '')
  const trimmedFilename = (shipFilename ?? '').trim()
  if (!trimmedServer || !trimmedFilename) return null

  const audioFN = convertFilename(shipId, voiceId)
  if (audioFN === null) return null

  const origin = /^https?:\/\//i.test(trimmedServer)
    ? trimmedServer
    : `https://${trimmedServer}`
  return `${origin}/kcs/sound/kc${trimmedFilename}/${audioFN}.mp3`
}

const pickRandomServer = (): string =>
  SERVERS[Math.floor(Math.random() * SERVERS.length)]

export const resolveServer = (
  state?: IState,
  fallbackServer: () => string = pickRandomServer,
): string | null => {
  const stateIp = state?.info?.server?.ip
  if (typeof stateIp === 'string' && stateIp.trim()) {
    return stateIp.trim()
  }
  if (typeof window !== 'undefined') {
    const hostIp = window._serverIp
    if (typeof hostIp === 'string' && hostIp.trim()) {
      return hostIp.trim()
    }
  }
  return fallbackServer()
}

export const readGraphFilename = (
  state: IState | undefined,
  shipId: number,
): string | undefined => {
  const graphs = state?.const?.$graphs
  if (graphs && graphs[shipId]?.api_filename) {
    return graphs[shipId].api_filename
  }
  const shipgraph = state?.const?.$shipgraph
  if (Array.isArray(shipgraph)) {
    const found = shipgraph.find((item) => item?.api_id === shipId)
    if (found?.api_filename) return found.api_filename
  }
  return undefined
}

const readActiveShipIdFromState = (
  requestedShipId: number,
  state: IState | undefined,
): number => {
  if (requestedShipId > 0) return requestedShipId
  const fleetFlagship = state?.info?.fleets?.[0]?.api_ship?.[0]
  if (typeof fleetFlagship !== 'number' || fleetFlagship <= 0) return 0
  return state?.info?.ships?.[fleetFlagship]?.api_ship_id ?? 0
}

interface BackupEntry {
  hadPrevious: boolean
  previous?: unknown
  writtenPresent: boolean
  written?: unknown
  intendedPresent?: boolean
  intended?: unknown
}

type BackupRecord = Partial<Record<VoiceConfigKey, BackupEntry>>

interface CacheEntry {
  ok: boolean
  expiresAt: number
}

const sameConfigValue = (a: unknown, b: unknown): boolean =>
  a === b || (a == null && b == null)

const isOwnedValue = (current: unknown, entry: BackupEntry): boolean => {
  const expectedWritten = entry.writtenPresent ? entry.written : undefined
  if (sameConfigValue(current, expectedWritten)) return true
  if (entry.intendedPresent !== undefined) {
    const expectedIntended = entry.intendedPresent ? entry.intended : undefined
    if (sameConfigValue(current, expectedIntended)) return true
  }
  return false
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

interface VoiceConfigLike {
  get: <T = any>(path: string, defaultValue?: T) => T
  set: (path: string, value?: unknown) => void
}

const readBackupFromConfig = (cfg: VoiceConfigLike): BackupRecord => {
  const raw = cfg.get<unknown>(AUDIO_BACKUP_CONFIG_KEY, undefined)
  if (!isPlainObject(raw)) return {}
  const result: BackupRecord = {}
  for (const key of VOICE_CONFIG_KEYS) {
    const item = raw[key]
    if (!isPlainObject(item)) continue
    result[key] = {
      hadPrevious: Boolean(item.hadPrevious),
      previous: item.previous,
      writtenPresent: Boolean(item.writtenPresent),
      written: item.written,
      ...(item.intendedPresent !== undefined
        ? {
            intendedPresent: Boolean(item.intendedPresent),
            intended: item.intended,
          }
        : {}),
    }
  }
  return result
}

const persistBackupToConfig = (cfg: VoiceConfigLike, backup: BackupRecord) => {
  const keys = Object.keys(backup) as VoiceConfigKey[]
  if (keys.length === 0) {
    cfg.set(AUDIO_BACKUP_CONFIG_KEY)
    return
  }
  cfg.set(AUDIO_BACKUP_CONFIG_KEY, { ...backup })
}

export interface VoiceSyncDeps {
  fetchImpl?: typeof fetch
  getConfig?: () => VoiceConfigLike | undefined
  getState?: () => IState | undefined
  getServer?: (state?: IState) => string | null
  checkMediaPlayable?: (url: string, signal: AbortSignal) => Promise<boolean>
  now?: () => number
  maxRetries?: number
  retryBaseDelayMs?: number
  cooldownRetryMs?: number
  probeTimeoutMs?: number
  maxCacheEntries?: number
  positiveCacheTtlMs?: number
  negativeCacheTtlMs?: number
}

export interface VoiceSyncManager {
  sync: (requestedShipId: number, state?: IState) => Promise<void>
  retryOnOnline: () => void
  invalidate: () => void
  restoreConfig: () => void
  abort: () => void
  clearCache: () => void
  getLastKey: () => string | null
}

const readDefaultConfig = () => {
  if (typeof window !== 'undefined' && window.config) {
    return window.config
  }
  return undefined
}

const readDefaultState = (): IState | undefined => {
  if (typeof window !== 'undefined' && typeof window.getStore === 'function') {
    return window.getStore()
  }
  return undefined
}

const shouldFallbackToGet = (status: number): boolean =>
  status === 405 || status === 501 || status === 403 || status === 400

const defaultCheckMediaPlayable = (
  url: string,
  signal: AbortSignal,
  timeoutMs = DEFAULT_PROBE_TIMEOUT_MS,
): Promise<boolean> => {
  if (typeof Audio !== 'function' || signal.aborted) {
    return Promise.resolve(false)
  }
  return new Promise<boolean>((resolve, reject) => {
    const audio = new Audio()
    audio.preload = 'metadata'
    let settled = false
    let timeoutId: ReturnType<typeof setTimeout> | null = null

    const cleanup = () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId)
        timeoutId = null
      }
      signal.removeEventListener('abort', onAbort)
      audio.removeEventListener('loadedmetadata', onReady)
      audio.removeEventListener('canplay', onReady)
      audio.removeEventListener('error', onError)
      audio.src = ''
    }

    const finish = (playable: boolean) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(playable)
    }

    const onAbort = () => finish(false)
    const onReady = () => finish(true)
    const onError = () => finish(false)

    if (timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        if (settled) return
        settled = true
        cleanup()
        const err = new Error('Media probe timed out')
        err.name = 'TimeoutError'
        reject(err)
      }, timeoutMs)
    }

    signal.addEventListener('abort', onAbort, { once: true })
    audio.addEventListener('loadedmetadata', onReady, { once: true })
    audio.addEventListener('canplay', onReady, { once: true })
    audio.addEventListener('error', onError, { once: true })
    audio.src = url
  })
}

export const createVoiceSyncManager = (
  deps: VoiceSyncDeps = {},
): VoiceSyncManager => {
  const nowFn = deps.now ?? Date.now
  const maxRetries = deps.maxRetries ?? MAX_RETRY_ATTEMPTS
  const retryBaseDelayMs = deps.retryBaseDelayMs ?? RETRY_BASE_DELAY_MS
  const cooldownRetryMs = deps.cooldownRetryMs ?? COOLDOWN_RETRY_MS
  const probeTimeoutMs = deps.probeTimeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS
  const maxCacheEntries = deps.maxCacheEntries ?? MAX_CACHE_ENTRIES
  const positiveCacheTtlMs = deps.positiveCacheTtlMs ?? POSITIVE_CACHE_TTL_MS
  const negativeCacheTtlMs = deps.negativeCacheTtlMs ?? NEGATIVE_CACHE_TTL_MS

  let activeController: AbortController | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let generation = 0
  let lastKey: string | null = null
  let lastRequestedShipId = 0
  let lastStatus: 'idle' | 'pending' | 'resolved' | 'failed' = 'idle'
  let retryCount = 0
  let nextRetryAt = 0
  let nextRevalidateAt = 0
  let hasMissingKey = false
  // Tracks which config keys already received a definitive OK result for `lastKey`
  // so partial retries/revalidations never re-probe or re-write succeeded keys.
  const resolvedKeys = new Set<VoiceConfigKey>()
  // Keys the user manually edited during the current session stay released so
  // subsequent ship switches never re-claim and overwrite them.
  const releasedKeys = new Set<VoiceConfigKey>()
  // Captures initial config values before any write in this session so edits
  // made while an initial 503/network retry is pending are detected and kept.
  const sessionBaselines = new Map<VoiceConfigKey, unknown>()

  // Generated once per manager lifecycle so missing server info never churns
  // dedup keys or causes Redux feedback loops.
  let stickyFallbackServer: string | null = null

  // Bounded LRU cache with distinct TTLs for positive and negative HTTP results.
  const availabilityCache = new Map<string, CacheEntry>()

  // Persisted ownership backup so user custom audio survives both plugin
  // reloads AND full poi restarts/crashes without clobbering manual edits.
  let backupLoaded = false
  let backup: BackupRecord = {}

  const getFetch = (): typeof fetch | undefined => {
    if (deps.fetchImpl) return deps.fetchImpl
    if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
      return window.fetch.bind(window)
    }
    if (typeof globalThis.fetch === 'function') {
      return globalThis.fetch.bind(globalThis)
    }
    return undefined
  }

  const getConfig = deps.getConfig ?? readDefaultConfig
  const getState = deps.getState ?? readDefaultState
  const checkMedia = deps.checkMediaPlayable

  const ensureBackupLoaded = (
    cfg: NonNullable<ReturnType<typeof getConfig>>,
  ): BackupRecord => {
    if (!backupLoaded) {
      backup = readBackupFromConfig(cfg)
      backupLoaded = true
    }
    return backup
  }

  const resolveEffectiveServer = (state?: IState): string | null => {
    if (deps.getServer) {
      return deps.getServer(state)
    }
    return resolveServer(state, () => {
      if (!stickyFallbackServer) {
        stickyFallbackServer = pickRandomServer()
      }
      return stickyFallbackServer
    })
  }

  const revertOwnedKeyToPrevious = (
    cfg: NonNullable<ReturnType<typeof getConfig>>,
    key: VoiceConfigKey,
  ) => {
    if (releasedKeys.has(key)) return
    const record = ensureBackupLoaded(cfg)
    const entry = record[key]
    if (!entry) return
    const current = cfg.get<unknown>(key, undefined)
    if (!isOwnedValue(current, entry)) {
      releasedKeys.add(key)
      delete record[key]
      persistBackupToConfig(cfg, record)
      return
    }
    if (entry.hadPrevious) {
      cfg.set(key, entry.previous)
    } else {
      cfg.set(key)
    }
    delete record[key]
    persistBackupToConfig(cfg, record)
    // Sync session baseline to the host-stored value after our own rollback so
    // the next successful write never mistakes our rollback for a user edit.
    sessionBaselines.set(key, cfg.get<unknown>(key, undefined))
  }

  const revertAllOwnedKeys = () => {
    const cfg = getConfig()
    if (!cfg) return
    const record = ensureBackupLoaded(cfg)
    const ownedKeys = Object.keys(record) as VoiceConfigKey[]
    for (const key of ownedKeys) {
      revertOwnedKeyToPrevious(cfg, key)
    }
  }

  // Persists ownership backup BEFORE overwriting the audio key so even an
  // abrupt save/crash between the two remote config calls can recover cleanly.
  const writeOwnedConfigKey = (
    cfg: NonNullable<ReturnType<typeof getConfig>>,
    key: VoiceConfigKey,
    value: string | null,
    preSyncValue: unknown,
  ) => {
    if (releasedKeys.has(key)) return
    const record = ensureBackupLoaded(cfg)
    const current = cfg.get<unknown>(key, undefined)
    const existing = record[key]

    if (existing) {
      if (!isOwnedValue(current, existing)) {
        // User manually changed this key while the plugin was running.
        releasedKeys.add(key)
        delete record[key]
        persistBackupToConfig(cfg, record)
        return
      }
    } else if (!sameConfigValue(current, preSyncValue)) {
      // User manually edited this key while async probes were in flight.
      releasedKeys.add(key)
      return
    } else {
      record[key] = {
        hadPrevious: current !== undefined,
        ...(current !== undefined ? { previous: current } : {}),
        writtenPresent: false,
      }
    }

    // Write backup BEFORE mutating the audio key so a mid-write snapshot still
    // records both the original value and the intended value.
    const intendedValue = value === null ? undefined : value
    record[key] = {
      ...record[key]!,
      intendedPresent: intendedValue !== undefined,
      ...(intendedValue !== undefined ? { intended: intendedValue } : {}),
    }
    persistBackupToConfig(cfg, record)

    cfg.set(key, value)
    // Read back the actual host-stored value (poi maps null -> default/undefined)
    // and finalize the persisted backup without leaving stale `intended` fields.
    const actualAfter = cfg.get<unknown>(key, undefined)
    const finalized: BackupEntry = {
      hadPrevious: record[key]!.hadPrevious,
      ...(record[key]!.hadPrevious ? { previous: record[key]!.previous } : {}),
      writtenPresent: actualAfter !== undefined,
      ...(actualAfter !== undefined ? { written: actualAfter } : {}),
    }
    record[key] = finalized
    persistBackupToConfig(cfg, record)
  }

  const cacheSet = (url: string, ok: boolean) => {
    if (availabilityCache.has(url)) {
      availabilityCache.delete(url)
    } else if (availabilityCache.size >= maxCacheEntries) {
      const oldestKey = availabilityCache.keys().next().value
      if (oldestKey !== undefined) {
        availabilityCache.delete(oldestKey)
      }
    }
    const ttl = ok ? positiveCacheTtlMs : negativeCacheTtlMs
    availabilityCache.set(url, { ok, expiresAt: nowFn() + ttl })
  }

  const cacheGet = (url: string): boolean | undefined => {
    const hit = availabilityCache.get(url)
    if (!hit) return undefined
    if (nowFn() >= hit.expiresAt) {
      availabilityCache.delete(url)
      return undefined
    }
    // Refresh LRU position.
    availabilityCache.delete(url)
    availabilityCache.set(url, hit)
    return hit.ok
  }

  const clearRetryTimer = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
  }

  const abort = () => {
    generation += 1
    clearRetryTimer()
    if (activeController) {
      activeController.abort()
      activeController = null
    }
    if (lastStatus === 'pending') {
      lastStatus = 'idle'
    }
  }

  const invalidate = () => {
    abort()
    lastKey = null
    lastStatus = 'idle'
    retryCount = 0
    nextRetryAt = 0
    nextRevalidateAt = 0
    hasMissingKey = false
    resolvedKeys.clear()
  }

  const clearCache = () => {
    availabilityCache.clear()
  }

  const restoreConfig = () => {
    invalidate()
    clearCache()
    stickyFallbackServer = null

    const cfg = getConfig()
    if (cfg) {
      const record = ensureBackupLoaded(cfg)
      for (const [rawKey, entry] of Object.entries(record)) {
        const key = rawKey as VoiceConfigKey
        if (!entry || releasedKeys.has(key)) continue
        const current = cfg.get<unknown>(key, undefined)
        if (isOwnedValue(current, entry)) {
          if (entry.hadPrevious) {
            cfg.set(key, entry.previous)
          } else {
            cfg.set(key)
          }
        }
      }
      cfg.set(AUDIO_BACKUP_CONFIG_KEY)
    }
    backup = {}
    backupLoaded = false
    releasedKeys.clear()
    sessionBaselines.clear()
  }

  const fetchWithTimeout = async (
    fetchImpl: typeof fetch,
    url: string,
    method: 'HEAD' | 'GET',
    parentSignal: AbortSignal,
  ): Promise<{ response: Response | null; timedOut: boolean; aborted: boolean }> => {
    const controller = new AbortController()
    let timedOut = false
    let timeoutId: ReturnType<typeof setTimeout> | null = null

    const onParentAbort = () => controller.abort()
    if (parentSignal.aborted) {
      return { response: null, timedOut: false, aborted: true }
    }
    parentSignal.addEventListener('abort', onParentAbort, { once: true })

    if (probeTimeoutMs > 0) {
      timeoutId = setTimeout(() => {
        timedOut = true
        controller.abort()
      }, probeTimeoutMs)
    }

    try {
      const response = await fetchImpl(url, {
        method,
        signal: controller.signal,
      })
      void response.body?.cancel?.().catch(() => undefined)
      return { response, timedOut: false, aborted: false }
    } catch (error) {
      if (parentSignal.aborted) {
        return { response: null, timedOut: false, aborted: true }
      }
      if (timedOut) {
        return { response: null, timedOut: true, aborted: false }
      }
      throw error
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId)
      parentSignal.removeEventListener('abort', onParentAbort)
    }
  }

  const checkMediaWithTimeout = async (
    url: string,
    parentSignal: AbortSignal,
  ): Promise<'playable' | 'unplayable' | 'timeout' | 'aborted'> => {
    if (parentSignal.aborted) return 'aborted'
    if (!checkMedia && typeof Audio !== 'function') return 'unplayable'

    const mediaController = new AbortController()
    const onParentAbort = () => mediaController.abort()
    parentSignal.addEventListener('abort', onParentAbort, { once: true })

    let timedOut = false
    let timeoutId: ReturnType<typeof setTimeout> | null = null
    if (probeTimeoutMs > 0) {
      timeoutId = setTimeout(() => {
        timedOut = true
        mediaController.abort()
      }, probeTimeoutMs)
    }

    try {
      const probePromise = checkMedia
        ? checkMedia(url, mediaController.signal)
        : defaultCheckMediaPlayable(url, mediaController.signal, probeTimeoutMs)

      const result =
        probeTimeoutMs > 0
          ? await Promise.race([
              probePromise,
              new Promise<'timeout'>((resolve) => {
                // Ensure we settle promptly even if an injected probe ignores abort.
                const poll = setTimeout(() => resolve('timeout'), probeTimeoutMs + 1)
                probePromise.finally(() => clearTimeout(poll)).catch(() => undefined)
              }),
            ])
          : await probePromise

      if (parentSignal.aborted) return 'aborted'
      if (timedOut || result === 'timeout') return 'timeout'
      return result ? 'playable' : 'unplayable'
    } catch (error) {
      if (parentSignal.aborted) return 'aborted'
      if (timedOut || (error instanceof Error && error.name === 'TimeoutError')) {
        return 'timeout'
      }
      return 'unplayable'
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId)
      parentSignal.removeEventListener('abort', onParentAbort)
    }
  }

  const probeVoiceUrl = async (
    fetchImpl: typeof fetch,
    url: string,
    parentSignal: AbortSignal,
  ): Promise<{ status: 'ok' | 'missing' | 'transient' | 'aborted' }> => {
    const cached = cacheGet(url)
    if (cached !== undefined) {
      return { status: cached ? 'ok' : 'missing' }
    }

    let remoteStatus: 'ok' | 'not_found' | 'transient'
    try {
      const head = await fetchWithTimeout(fetchImpl, url, 'HEAD', parentSignal)
      if (head.aborted) return { status: 'aborted' }
      if (head.timedOut) {
        remoteStatus = 'transient'
      } else {
        let resp = head.response!
        if (shouldFallbackToGet(resp.status)) {
          const get = await fetchWithTimeout(fetchImpl, url, 'GET', parentSignal)
          if (get.aborted) return { status: 'aborted' }
          if (get.timedOut) {
            remoteStatus = 'transient'
          } else {
            resp = get.response!
            remoteStatus = resp.ok
              ? 'ok'
              : resp.status === 404 || resp.status === 410
                ? 'not_found'
                : 'transient'
          }
        } else {
          remoteStatus = resp.ok
            ? 'ok'
            : resp.status === 404 || resp.status === 410
              ? 'not_found'
              : 'transient'
        }
      }
    } catch {
      if (parentSignal.aborted) return { status: 'aborted' }
      remoteStatus = 'transient'
    }

    if (remoteStatus === 'ok') {
      cacheSet(url, true)
      return { status: 'ok' }
    }

    // Check poi's local/hacked `.mp3` media path whenever remote probe fails
    // (404/410, 5xx, 403, network error, or timeout).
    const media = await checkMediaWithTimeout(url, parentSignal)
    if (media === 'aborted') return { status: 'aborted' }
    if (media === 'playable') {
      cacheSet(url, true)
      return { status: 'ok' }
    }
    if (media === 'timeout') {
      return { status: 'transient' }
    }

    // Only definitively missing resources (404/410 with unplayable local media)
    // enter the short-TTL negative cache.
    if (remoteStatus === 'not_found') {
      cacheSet(url, false)
      return { status: 'missing' }
    }

    return { status: 'transient' }
  }

  const sync = async (requestedShipId: number, explicitState?: IState) => {
    if (requestedShipId < 0) {
      invalidate()
      revertAllOwnedKeys()
      return
    }
    const state = explicitState ?? getState()
    const shipId = readActiveShipIdFromState(requestedShipId, state)
    if (shipId <= 0) {
      invalidate()
      revertAllOwnedKeys()
      return
    }

    const shipFilename = readGraphFilename(state, shipId)
    const server = resolveEffectiveServer(state)
    if (!server || !shipFilename) {
      invalidate()
      revertAllOwnedKeys()
      return
    }

    const dedupKey = `${shipId}|${server}|${shipFilename}`
    const now = nowFn()
    const isSameTarget = dedupKey === lastKey

    if (isSameTarget) {
      if (lastStatus === 'pending') return
      if (lastStatus === 'resolved') {
        if (!hasMissingKey || now < nextRevalidateAt) return
      }
      if (lastStatus === 'failed' && now < nextRetryAt) {
        return
      }
      if (lastStatus === 'failed' && retryCount >= maxRetries) {
        // Cooldown expired: allow a fresh retry cycle.
        retryCount = 0
      }
    } else {
      retryCount = 0
      nextRetryAt = 0
      nextRevalidateAt = 0
      hasMissingKey = false
      resolvedKeys.clear()
    }

    abort()
    const currentGen = generation
    const controller = new AbortController()
    activeController = controller
    lastKey = dedupKey
    lastRequestedShipId = requestedShipId
    lastStatus = 'pending'

    const fetchImpl = getFetch()
    const cfg = getConfig()
    if (!fetchImpl || !cfg) {
      lastStatus = 'idle'
      activeController = null
      return
    }

    let hadTransientFailure = false
    let hadMissing = false
    const pendingKeys = isSameTarget
      ? VOICE_CONFIG_KEYS.filter((key) => !resolvedKeys.has(key))
      : VOICE_CONFIG_KEYS

    const preSyncValues: Partial<Record<VoiceConfigKey, unknown>> = {}
    for (const key of pendingKeys) {
      const current = cfg.get<unknown>(key, undefined)
      if (!sessionBaselines.has(key)) {
        sessionBaselines.set(key, current)
      }
      preSyncValues[key] = sessionBaselines.get(key)
    }

    const tasks = pendingKeys.map(async (key) => {
      const voiceId = NOTIFICATION_VOICE_CONFIG[key]
      const url = buildVoiceUrl(server, shipFilename, shipId, voiceId)
      if (!url) return

      try {
        const result = await probeVoiceUrl(fetchImpl, url, controller.signal)
        if (
          result.status === 'aborted' ||
          controller.signal.aborted ||
          currentGen !== generation
        ) {
          return
        }
        if (result.status === 'transient') {
          hadTransientFailure = true
          // If switching to a different ship, revert any previous ship's owned
          // CDN URL back to the user's original audio instead of leaving the
          // wrong ship's voice active for automatic notifications.
          if (!isSameTarget) {
            revertOwnedKeyToPrevious(cfg, key)
          }
          return
        }
        if (result.status === 'ok') {
          resolvedKeys.add(key)
          writeOwnedConfigKey(cfg, key, url, preSyncValues[key])
          return
        }
        // Definitively missing (404/410 + no local media).
        hadMissing = true
        writeOwnedConfigKey(cfg, key, null, preSyncValues[key])
      } catch (error) {
        if (
          controller.signal.aborted ||
          currentGen !== generation ||
          (error instanceof Error && error.name === 'AbortError')
        ) {
          return
        }
        hadTransientFailure = true
        if (!isSameTarget) {
          revertOwnedKeyToPrevious(cfg, key)
        }
      }
    })

    await Promise.all(tasks)

    if (controller.signal.aborted || currentGen !== generation) return
    activeController = null

    if (hadTransientFailure) {
      retryCount += 1
      lastStatus = 'failed'
      const delayMs =
        retryCount < maxRetries
          ? retryBaseDelayMs * 2 ** (retryCount - 1)
          : cooldownRetryMs
      nextRetryAt = nowFn() + delayMs
      clearRetryTimer()
      retryTimer = setTimeout(() => {
        retryTimer = null
        if (currentGen === generation) {
          void sync(lastRequestedShipId, getState())
        }
      }, delayMs)
    } else {
      retryCount = 0
      nextRetryAt = 0
      hasMissingKey = hadMissing
      nextRevalidateAt = hadMissing ? nowFn() + negativeCacheTtlMs : 0
      lastStatus = 'resolved'
      clearRetryTimer()
      if (hadMissing && negativeCacheTtlMs > 0) {
        retryTimer = setTimeout(() => {
          retryTimer = null
          if (currentGen === generation) {
            void sync(lastRequestedShipId, getState())
          }
        }, negativeCacheTtlMs)
      }
    }
  }

  const retryOnOnline = () => {
    if (!lastKey) return
    if (lastStatus !== 'failed' && !(lastStatus === 'resolved' && hasMissingKey)) {
      return
    }
    clearRetryTimer()
    nextRetryAt = 0
    nextRevalidateAt = 0
    retryCount = 0
    void sync(lastRequestedShipId, getState())
  }

  return {
    sync,
    retryOnOnline,
    invalidate,
    restoreConfig,
    abort,
    clearCache,
    getLastKey: () => lastKey,
  }
}

export const voiceSyncManager = createVoiceSyncManager()

const readBooleanConfig = (
  cfg: HourlyNotifyOptions['config'],
  state: IState | undefined,
  path: string,
  fallback: boolean,
): boolean => {
  if (cfg) {
    return Boolean(cfg.get(path, fallback))
  }
  const parts = path.split('.')
  let current: unknown = state?.config
  for (const part of parts) {
    if (current === null || typeof current !== 'object') return fallback
    current = (current as Record<string, unknown>)[part]
  }
  return current === undefined ? fallback : Boolean(current)
}

const readNumberConfig = (
  cfg: HourlyNotifyOptions['config'],
  state: IState | undefined,
  path: string,
  fallback: number,
): number => {
  let raw: unknown
  if (cfg) {
    raw = cfg.get(path, fallback)
  } else {
    const parts = path.split('.')
    let current: unknown = state?.config
    for (const part of parts) {
      if (current === null || typeof current !== 'object') {
        raw = undefined
        break
      }
      current = (current as Record<string, unknown>)[part]
      raw = current
    }
  }
  return typeof raw === 'number' && Number.isInteger(raw) && raw > 0
    ? raw
    : fallback
}

// Triggers an hourly notification voice line.
// When `force` is false (scheduled tick), requires game muted, hourly voice
// enabled, and that the scheduled time is within the stale tolerance window.
// When `force` is true (manual audition button), bypasses those gates.
export const triggerHourlyNotify = (
  options: number | HourlyNotifyOptions = {},
): boolean => {
  const opts: HourlyNotifyOptions =
    typeof options === 'number' ? { time: options } : options
  const state = opts.state ?? readDefaultState()
  if (!state) return false

  const cfg =
    opts.config ?? (opts.state !== undefined ? undefined : readDefaultConfig())
  const notifyFn =
    opts.notify ??
    (typeof window !== 'undefined' ? window.notify : undefined)
  if (!notifyFn) return false

  const force = Boolean(opts.force)
  const nowMs = Date.now()
  if (!force) {
    if (
      typeof opts.time === 'number' &&
      opts.time > 0 &&
      Math.abs(nowMs - opts.time) > HOURLY_STALE_TOLERANCE_MS
    ) {
      return false
    }
    const muted = readBooleanConfig(cfg, state, 'poi.content.muted', false)
    const enabled = readBooleanConfig(
      cfg,
      state,
      'plugin.secretary.hourly_voice_enable',
      false,
    )
    if (!muted || !enabled) return false
  }

  const pinnedId = readNumberConfig(cfg, state, 'plugin.secretary.ship', 0)
  const shipId = readActiveShipIdFromState(pinnedId, state)
  if (shipId <= 0) return false

  const ship = state.const?.$ships?.[shipId]
  if (!ship || !hasHourlyVoice(ship)) return false

  const shipFilename = readGraphFilename(state, shipId)
  const server = resolveServer(state)
  if (!server || !shipFilename) return false

  const targetTime =
    typeof opts.time === 'number' && opts.time > 0 ? opts.time : nowMs
  const nowHour = new Date(targetTime).getHours()

  const audioUrl = buildVoiceUrl(server, shipFilename, shipId, nowHour + 30)
  if (!audioUrl) return false

  notifyFn(null, { audio: audioUrl })
  return true
}
