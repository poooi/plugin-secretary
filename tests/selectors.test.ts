import { describe, expect, it } from 'vitest'

import {
  activeSecretaryShipIdSelector,
  adjustedRemodelChainsSelector,
  enableHourlyVoiceSelector,
  graphsMapSelector,
  notifySecretaryIdSelector,
  ourShipsSelector,
  secretaryShipIdSelector,
  shipDataSelector,
  shipUniqueMapSelector,
  sortedShipsSelector,
} from '../src/selectors'
import { buildShipSearchIndex, createIndexedShipMatcher, createShipNameMatcher } from '../src/utils'
import { withAlpha } from '../src/views/styles'
import { createEmptyState, createSecretaryState } from '../preview/fixtures'

describe('secretary selectors', () => {
  it('excludes enemies with falsy api_sortno and computes hourly voice bitmask accurately', () => {
    const state = createSecretaryState()
    const ourShips = ourShipsSelector(state)
    expect(ourShips[1501]).toBeUndefined()
    expect(ourShips[426]).toBeDefined()

    const data = shipDataSelector(state)
    expect(data[426].hasHourlyVoice).toBe(true) // api_voicef = 3
    expect(data[9].hasHourlyVoice).toBe(false) // api_voicef = 1
    expect(data[195].hasHourlyVoice).toBe(false) // api_voicef = 4 (special idle, NOT hourly!)
    expect(data[591].hasHourlyVoice).toBe(true) // api_voicef = 7
    expect(data[426].romaji).toBe('fubuki')
  })

  it('prefers $graphs and falls back to indexing $shipgraph array', () => {
    const withGraphs = createSecretaryState()
    expect(graphsMapSelector(withGraphs)[426].api_filename).toBe('mockship426')

    const fallbackState = createSecretaryState()
    fallbackState.const.$graphs = {}
    expect(graphsMapSelector(fallbackState)[426].api_filename).toBe('mockship426')
  })

  it('handles linear, convertible/circular, and orphan-cycle remodel chains cleanly', () => {
    const state = createSecretaryState()
    // Add an orphan cycle (9001 <-> 9002) with no external entry node.
    state.const.$ships[9001] = {
      api_id: 9001,
      api_sortno: 901,
      api_name: 'Cycle A',
      api_yomi: 'さいくるえー',
      api_stype: 2,
      api_ctype: 99,
      api_aftershipid: '9002',
      api_voicef: 0,
    }
    state.const.$ships[9002] = {
      api_id: 9002,
      api_sortno: 902,
      api_name: 'Cycle B',
      api_yomi: 'さいくるびー',
      api_stype: 2,
      api_ctype: 99,
      api_aftershipid: '9001',
      api_voicef: 0,
    }

    const chains = adjustedRemodelChainsSelector(state)
    const uniqueMap = shipUniqueMapSelector(state)

    // Linear chain
    expect(chains[9]).toEqual([9, 201, 426])
    expect(chains[426]).toEqual([9, 201, 426])
    expect(uniqueMap[426]).toBe(9)

    // Convertible/circular tail (Shoukaku -> Kai -> Kai Ni <-> Kai Ni A)
    expect(chains[110]).toEqual([110, 288, 461, 466])
    expect(chains[466]).toEqual([110, 288, 461, 466])
    expect(uniqueMap[466]).toBe(110)

    // Orphan cycle deterministically rooted at lowest api_id
    expect(chains[9001]).toEqual([9001, 9002])
    expect(chains[9002]).toEqual([9001, 9002])
    expect(uniqueMap[9001]).toBe(9001)
    expect(uniqueMap[9002]).toBe(9001)
  })

  it('safely handles empty/sparse fleets and sanitizes config values', () => {
    const empty = createEmptyState()
    expect(secretaryShipIdSelector(empty)).toBe(0)
    expect(notifySecretaryIdSelector(empty)).toBe(0)
    expect(enableHourlyVoiceSelector(empty)).toBe(false)
    expect(activeSecretaryShipIdSelector(empty)).toBe(0)

    const sparse = createSecretaryState()
    sparse.info.fleets = [undefined as any]
    expect(secretaryShipIdSelector(sparse)).toBe(0)

    const invalidConfig = createSecretaryState()
    invalidConfig.config.plugin.secretary.ship = -5 as any
    expect(notifySecretaryIdSelector(invalidConfig)).toBe(0)
  })

  it('preserves selector reference stability across unrelated state updates', () => {
    const state1 = createSecretaryState()
    const ships1 = shipDataSelector(state1)
    const sorted1 = sortedShipsSelector(state1)

    const state2 = {
      ...state1,
      config: {
        ...state1.config,
        plugin: { secretary: { ship: 131, hourly_voice_enable: true } },
      },
    }
    expect(shipDataSelector(state2)).toBe(ships1)
    expect(sortedShipsSelector(state2)).toBe(sorted1)
  })
})

describe('createShipNameMatcher', () => {
  const sample = {
    api_name: '翔鶴改二甲',
    api_yomi: 'しょうかく',
    api_sortno: 366,
    romaji: 'shoukaku',
    hiragana: 'しょうかく',
    localizedName: 'Shoukaku Kai Ni A',
  }

  it('matches localized name, Japanese name, hiragana, romaji, and sortno', () => {
    expect(createShipNameMatcher('Shoukaku')(sample)).toBeGreaterThan(0)
    expect(createShipNameMatcher('shoukaku')(sample)).toBeGreaterThan(0)
    expect(createShipNameMatcher('しょうかく')(sample)).toBeGreaterThan(0)
    expect(createShipNameMatcher('ショウカク')(sample)).toBeGreaterThan(0)
    expect(createShipNameMatcher('翔鶴')(sample)).toBeGreaterThan(0)
    expect(createShipNameMatcher('0366')(sample)).toBeGreaterThan(0)
    expect(createShipNameMatcher('366')(sample)).toBeGreaterThan(0)
    expect(createShipNameMatcher('yamato')(sample)).toBe(0)
  })

  it('supports /regex/flags and safely falls back on invalid regex', () => {
    expect(createShipNameMatcher('/kai ni a/i')(sample)).toBeGreaterThan(0)
    expect(createShipNameMatcher('/^yamato/i')(sample)).toBe(0)
    expect(() => createShipNameMatcher('/[invalid/')(sample)).not.toThrow()
    expect(createShipNameMatcher('/[invalid/')(sample)).toBe(0)
  })

  it('precomputes search index fields once and matches via createIndexedShipMatcher', () => {
    const state = createSecretaryState()
    const ships = sortedShipsSelector(state)
    const index = buildShipSearchIndex(ships, (name) =>
      name === '翔鶴改二甲' ? 'Shoukaku Kai Ni A' : name,
    )
    const matcher = createIndexedShipMatcher('shoukaku')
    const matched = index.filter((entry) => matcher(entry) > 0)
    expect(matched.some((entry) => entry.ship.api_id === 466)).toBe(true)
  })
})

describe('withAlpha helper', () => {
  it('converts #rgb, #rrggbb, rgb(), and rgba() accurately without polished', () => {
    expect(withAlpha('#0af', 0.5)).toBe('rgba(0, 170, 255, 0.5)')
    expect(withAlpha('#106ba3', 0.25)).toBe('rgba(16, 107, 163, 0.25)')
    expect(withAlpha('rgb(16, 107, 163)', 0.4)).toBe('rgba(16, 107, 163, 0.4)')
    expect(withAlpha('rgba(16, 107, 163, 0.9)', 0.1)).toBe('rgba(16, 107, 163, 0.1)')
    expect(withAlpha('var(--custom)', 0.5)).toBe('var(--custom)')
  })
})
