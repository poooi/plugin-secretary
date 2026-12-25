import type {
  APIMstShip,
  APIMstShipgraph,
} from 'kcsapi/api_start2/getData/response'
import { createSelector } from 'reselect'
import { toHiragana, toRomaji } from 'wanakana'
import type {
  Dictionary,
  IInfoState,
  IState,
} from 'views/utils/selectors'

import type { ShipVoiceEntry } from './types'
import { getConfigValue } from './utils'
import { hasHourlyVoice } from './voice'

const EMPTY_SHIPS: Dictionary<APIMstShip> = {}
const EMPTY_GRAPHS: Dictionary<APIMstShipgraph> = {}
const EMPTY_FLEETS: NonNullable<IInfoState['fleets']> = []
const EMPTY_OWNED_SHIPS: NonNullable<IInfoState['ships']> = {}

export const constShipsSelector = (state: IState): Dictionary<APIMstShip> =>
  state?.const?.$ships ?? EMPTY_SHIPS

const rawGraphsSelector = (state: IState) => state?.const?.$graphs
const rawShipgraphSelector = (state: IState) => state?.const?.$shipgraph

export const graphsMapSelector = createSelector(
  [rawGraphsSelector, rawShipgraphSelector],
  (graphs, shipgraph): Dictionary<APIMstShipgraph> => {
    if (graphs && Object.keys(graphs).length > 0) {
      return graphs
    }
    if (Array.isArray(shipgraph) && shipgraph.length > 0) {
      const indexed: Dictionary<APIMstShipgraph> = {}
      for (const entry of shipgraph) {
        if (entry && typeof entry.api_id === 'number') {
          indexed[entry.api_id] = entry
        }
      }
      return indexed
    }
    return EMPTY_GRAPHS
  },
)

export const fleetsSelector = (state: IState) =>
  state?.info?.fleets ?? EMPTY_FLEETS

export const ownedShipsSelector = (state: IState) =>
  state?.info?.ships ?? EMPTY_OWNED_SHIPS

export const serverIpSelector = (state: IState): string | null =>
  state?.info?.server?.ip ?? null

export const ourShipsSelector = createSelector(
  [constShipsSelector],
  ($ships): Dictionary<APIMstShip> => {
    const result: Dictionary<APIMstShip> = {}
    for (const ship of Object.values($ships)) {
      if (ship && ship.api_sortno) {
        result[ship.api_id] = ship
      }
    }
    return result
  },
)

export const shipDataSelector = createSelector(
  [ourShipsSelector, graphsMapSelector],
  (ships, graphs): Record<number, ShipVoiceEntry> => {
    const result: Record<number, ShipVoiceEntry> = {}
    for (const ship of Object.values(ships)) {
      const graph = graphs[ship.api_id]
      const yomi = ship.api_yomi ?? ''
      result[ship.api_id] = {
        api_id: ship.api_id,
        api_sortno: ship.api_sortno,
        api_name: ship.api_name ?? '',
        api_yomi: yomi,
        api_stype: ship.api_stype,
        api_ctype: ship.api_ctype,
        api_aftershipid: ship.api_aftershipid,
        api_voicef: ship.api_voicef,
        api_filename: graph?.api_filename,
        romaji: yomi ? toRomaji(yomi) : '',
        hiragana: yomi ? toHiragana(yomi) : '',
        hasHourlyVoice: hasHourlyVoice(ship),
      }
    }
    return result
  },
)

export const secretaryShipIdSelector = createSelector(
  [fleetsSelector, ownedShipsSelector],
  (fleets, ownedShips): number => {
    const flagshipInstanceId = fleets[0]?.api_ship?.[0]
    if (typeof flagshipInstanceId !== 'number' || flagshipInstanceId <= 0) {
      return 0
    }
    return ownedShips[flagshipInstanceId]?.api_ship_id ?? 0
  },
)

const parseAfterShipId = (ship: APIMstShip | undefined): number => {
  if (!ship?.api_aftershipid) return 0
  const parsed = Number(ship.api_aftershipid)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0
}

const traceChainFrom = (
  $ships: Dictionary<APIMstShip>,
  startId: number,
): number[] => {
  const chain: number[] = []
  const visited = new Set<number>()
  let currentId = startId
  while (currentId > 0 && !visited.has(currentId) && $ships[currentId]) {
    visited.add(currentId)
    chain.push(currentId)
    currentId = parseAfterShipId($ships[currentId])
  }
  return chain
}

interface RemodelChainIndex {
  chainsByShipId: Record<number, number[]>
  uniqueRootByShipId: Record<number, number>
  chainIndexByShipId: Record<number, number>
}

// Builds complete remodel chains for every ship in `ourShips`:
// - Linear chains (A -> B -> C) root at A.
// - Convertible/circular tails (A -> B -> C <-> D) root at A and include all forms once.
// - Orphan cycles with no non-cyclic entry (X <-> Y) root deterministically at the lowest api_id.
const remodelChainIndexSelector = createSelector(
  [ourShipsSelector],
  ($ships): RemodelChainIndex => {
    const incomingTargets = new Set<number>()
    const allIds = Object.values($ships)
      .map((ship) => ship.api_id)
      .sort((a, b) => a - b)

    for (const id of allIds) {
      const next = parseAfterShipId($ships[id])
      if (next > 0 && $ships[next]) {
        incomingTargets.add(next)
      }
    }

    const chainsByShipId: Record<number, number[]> = {}
    const uniqueRootByShipId: Record<number, number> = {}
    const chainIndexByShipId: Record<number, number> = {}

    const registerFromRoot = (rootId: number) => {
      const chain = traceChainFrom($ships, rootId)
      for (let index = 0; index < chain.length; index += 1) {
        const memberId = chain[index]
        if (!(memberId in uniqueRootByShipId)) {
          uniqueRootByShipId[memberId] = rootId
          chainsByShipId[memberId] = chain
          chainIndexByShipId[memberId] = index
        }
      }
    }

    // Pass 1: roots with no incoming remodel edge.
    for (const id of allIds) {
      if (!incomingTargets.has(id)) {
        registerFromRoot(id)
      }
    }

    // Pass 2: orphan cycles with no external entry node.
    for (const id of allIds) {
      if (!(id in uniqueRootByShipId)) {
        registerFromRoot(id)
      }
    }

    return { chainsByShipId, uniqueRootByShipId, chainIndexByShipId }
  },
)

export const adjustedRemodelChainsSelector = createSelector(
  [remodelChainIndexSelector],
  (index): Record<number, number[]> => index.chainsByShipId,
)

export const shipUniqueMapSelector = createSelector(
  [remodelChainIndexSelector],
  (index): Record<number, number> => index.uniqueRootByShipId,
)

export const shipChainIndexMapSelector = createSelector(
  [remodelChainIndexSelector],
  (index): Record<number, number> => index.chainIndexByShipId,
)

export const notifySecretaryIdSelector = (state: IState): number => {
  const raw = getConfigValue<unknown>(state, 'plugin.secretary.ship', 0)
  return typeof raw === 'number' && Number.isInteger(raw) && raw > 0 ? raw : 0
}

export const enableHourlyVoiceSelector = (state: IState): boolean =>
  Boolean(
    getConfigValue<unknown>(state, 'plugin.secretary.hourly_voice_enable', false),
  )

export const activeSecretaryShipIdSelector = createSelector(
  [notifySecretaryIdSelector, secretaryShipIdSelector],
  (pinnedId, flagshipId): number => pinnedId || flagshipId,
)

// Lightweight selector for the main panel so closed-picker renders never run
// `wanakana` transliteration or sort the entire 850+ ship roster.
export interface ActiveSecretarySummary {
  api_id: number
  api_name: string
  api_filename: string | undefined
  hasHourlyVoice: boolean
}

export const activeSecretarySummarySelector = createSelector(
  [ourShipsSelector, graphsMapSelector, activeSecretaryShipIdSelector],
  (ships, graphs, shipId): ActiveSecretarySummary | undefined => {
    if (shipId <= 0) return undefined
    const ship = ships[shipId]
    if (!ship) return undefined
    return {
      api_id: ship.api_id,
      api_name: ship.api_name ?? '',
      api_filename: graphs[shipId]?.api_filename,
      hasHourlyVoice: hasHourlyVoice(ship),
    }
  },
)

export interface ActiveRemodelMember {
  api_id: number
  api_name: string
  hasHourlyVoice: boolean
}

export const activeRemodelChainSelector = createSelector(
  [ourShipsSelector, adjustedRemodelChainsSelector, activeSecretaryShipIdSelector],
  (ships, chains, shipId): ActiveRemodelMember[] => {
    if (shipId <= 0) return []
    const chain = chains[shipId]
    if (!chain || chain.length <= 1) return []
    const members: ActiveRemodelMember[] = []
    for (const memberId of chain) {
      const ship = ships[memberId]
      if (!ship) continue
      members.push({
        api_id: ship.api_id,
        api_name: ship.api_name ?? '',
        hasHourlyVoice: hasHourlyVoice(ship),
      })
    }
    return members
  },
)

export const sortedShipsSelector = createSelector(
  [
    shipDataSelector,
    shipUniqueMapSelector,
    shipChainIndexMapSelector,
  ],
  (ships, uniqueMap, chainIndexMap): ShipVoiceEntry[] =>
    Object.values(ships).sort((a, b) => {
      const stypeDiff = (a.api_stype ?? 0) - (b.api_stype ?? 0)
      if (stypeDiff !== 0) return stypeDiff
      const ctypeDiff = (a.api_ctype ?? 0) - (b.api_ctype ?? 0)
      if (ctypeDiff !== 0) return ctypeDiff
      const uniqueDiff =
        (uniqueMap[a.api_id] ?? a.api_id) - (uniqueMap[b.api_id] ?? b.api_id)
      if (uniqueDiff !== 0) return uniqueDiff
      const chainIndexA = chainIndexMap[a.api_id] ?? -1
      const chainIndexB = chainIndexMap[b.api_id] ?? -1
      if (chainIndexA !== chainIndexB) return chainIndexA - chainIndexB
      const sortnoDiff = (a.api_sortno ?? 0) - (b.api_sortno ?? 0)
      if (sortnoDiff !== 0) return sortnoDiff
      return a.api_id - b.api_id
    }),
)
