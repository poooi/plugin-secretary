import { store } from 'views/create-store'

import { scheduler } from './scheduler'
import { activeSecretaryShipIdSelector } from './selectors'
import type { PluginContext } from './types'
import { triggerHourlyNotify, voiceSyncManager } from './voice'

const ONE_HOUR_MS = 1000 * 60 * 60

let unsubscribeStore: (() => void) | null = null
let cancelHourlyTask: (() => void) | null = null
let onlineListener: (() => void) | null = null
let isLoaded = false

// Zero-allocation primitive/reference snapshot for the O(1) store fast path.
let hasSnapshot = false
let lastPinnedRaw: unknown
let lastFlagshipInstanceId: unknown
let lastFlagshipMstId: unknown
let lastServerIp: unknown
let lastGraphsRef: unknown
let lastShipgraphRef: unknown

const getNextHourMs = (now = Date.now()): number => {
  const nextHour = new Date(now)
  nextHour.setHours(nextHour.getHours() + 1, 0, 0, 0)
  return nextHour.getTime()
}

const syncFromStore = (force = false) => {
  if (!store || typeof store.getState !== 'function') return
  const state = store.getState()
  const pinnedRaw = state?.config?.plugin?.secretary?.ship
  const flagshipInstanceId = state?.info?.fleets?.[0]?.api_ship?.[0]
  const flagshipMstId =
    typeof flagshipInstanceId === 'number' && flagshipInstanceId > 0
      ? state?.info?.ships?.[flagshipInstanceId]?.api_ship_id
      : undefined
  const serverIp = state?.info?.server?.ip
  const graphsRef = state?.const?.$graphs
  const shipgraphRef = state?.const?.$shipgraph

  if (
    !force &&
    hasSnapshot &&
    pinnedRaw === lastPinnedRaw &&
    flagshipInstanceId === lastFlagshipInstanceId &&
    flagshipMstId === lastFlagshipMstId &&
    serverIp === lastServerIp &&
    graphsRef === lastGraphsRef &&
    shipgraphRef === lastShipgraphRef
  ) {
    return
  }

  hasSnapshot = true
  lastPinnedRaw = pinnedRaw
  lastFlagshipInstanceId = flagshipInstanceId
  lastFlagshipMstId = flagshipMstId
  lastServerIp = serverIp
  lastGraphsRef = graphsRef
  lastShipgraphRef = shipgraphRef

  const activeShipId = activeSecretaryShipIdSelector(state)
  void voiceSyncManager.sync(activeShipId, state)
}

const detachRuntime = () => {
  if (unsubscribeStore) {
    unsubscribeStore()
    unsubscribeStore = null
  }
  if (cancelHourlyTask) {
    cancelHourlyTask()
    cancelHourlyTask = null
  }
  if (onlineListener && typeof window !== 'undefined') {
    window.removeEventListener('online', onlineListener)
    onlineListener = null
  }
  hasSnapshot = false
  lastPinnedRaw = undefined
  lastFlagshipInstanceId = undefined
  lastFlagshipMstId = undefined
  lastServerIp = undefined
  lastGraphsRef = undefined
  lastShipgraphRef = undefined
  scheduler.clear()
  // Invalidate pending/resolved sync state without touching user config backup.
  voiceSyncManager.invalidate()
}

const unloadRuntime = () => {
  detachRuntime()
  if (!isLoaded) return
  isLoaded = false
  voiceSyncManager.restoreConfig()
}

export const pluginDidLoad = (context?: PluginContext): void => {
  detachRuntime()
  isLoaded = true

  cancelHourlyTask = scheduler.schedule(
    (scheduledTime) => {
      triggerHourlyNotify({ time: scheduledTime })
    },
    {
      time: getNextHourMs(),
      interval: ONE_HOUR_MS,
      allowImmediate: true,
    },
  )

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    onlineListener = () => {
      voiceSyncManager.retryOnOnline()
    }
    window.addEventListener('online', onlineListener)
  }

  if (store && typeof store.subscribe === 'function') {
    syncFromStore(true)
    unsubscribeStore = store.subscribe(() => syncFromStore(false))
  } else {
    const pinnedShipId =
      typeof window !== 'undefined' && window.config
        ? window.config.get<number>('plugin.secretary.ship', 0)
        : 0
    void voiceSyncManager.sync(
      typeof pinnedShipId === 'number' && pinnedShipId > 0 ? pinnedShipId : 0,
    )
  }

  context?.onDispose?.(unloadRuntime)
}

export const pluginWillUnload = (): void => {
  unloadRuntime()
}
