import { toHiragana, toRomaji } from 'wanakana'

import type { ShipVoiceEntry } from './types'

export const getConfigValue = <T>(
  state: { config?: unknown } | undefined,
  path: string,
  fallback: T,
): T => {
  const parts = path.split('.')
  let current: unknown = state?.config
  for (const part of parts) {
    if (current === null || typeof current !== 'object') {
      return fallback
    }
    current = (current as Record<string, unknown>)[part]
  }
  return current === undefined ? fallback : (current as T)
}

export interface ShipMatchCandidate {
  api_name: string
  api_yomi?: string
  api_sortno?: number
  romaji: string
  hiragana: string
  localizedName?: string
}

export interface IndexedShipEntry {
  readonly ship: ShipVoiceEntry
  readonly localizedName: string
  readonly localizedLower: string
  readonly rawLower: string
  readonly yomiLower: string
  readonly hiraganaLower: string
  readonly romajiLower: string
  readonly localizedHiraLower: string
  readonly localizedRomajiLower: string
  readonly sortRaw: string
  readonly sortPadded: string
}

const hasNonAscii = (value: string): boolean => {
  for (let i = 0; i < value.length; i += 1) {
    if (value.charCodeAt(i) > 127) return true
  }
  return false
}

// Precomputes lowercased and transliterated search fields once per
// `(sortedShips, language)` so keystrokes never call `tRes()` or `wanakana`
// across hundreds of ships.
export const buildShipSearchIndex = (
  ships: readonly ShipVoiceEntry[],
  translateName: (apiName: string) => string,
): IndexedShipEntry[] =>
  ships.map((ship) => {
    const localizedName = translateName(ship.api_name)
    const rawLower = ship.api_name.toLowerCase()
    const localizedLower = localizedName.toLowerCase()
    const yomiLower = (ship.api_yomi ?? '').toLowerCase()
    const hiraganaLower = ship.hiragana.toLowerCase()
    const romajiLower = ship.romaji.toLowerCase()
    const needsLocalizedTranslit =
      Boolean(localizedLower) &&
      localizedLower !== rawLower &&
      hasNonAscii(localizedName)
    const localizedHiraLower = needsLocalizedTranslit
      ? toHiragana(localizedName).toLowerCase()
      : ''
    const localizedRomajiLower = needsLocalizedTranslit
      ? toRomaji(localizedName).toLowerCase()
      : ''
    const sortRaw =
      typeof ship.api_sortno === 'number' ? String(ship.api_sortno) : ''
    const sortPadded = sortRaw ? sortRaw.padStart(4, '0') : ''

    return {
      ship,
      localizedName,
      localizedLower,
      rawLower,
      yomiLower,
      hiraganaLower,
      romajiLower,
      localizedHiraLower,
      localizedRomajiLower,
      sortRaw,
      sortPadded,
    }
  })

export type IndexedShipMatcher = (entry: IndexedShipEntry) => number
export type ShipNameMatcher = (candidate: ShipMatchCandidate) => number

const alwaysMatchIndexed: IndexedShipMatcher = () => 1

const REGEX_QUERY_RE = /^\/(.+)\/([dgimsuvy]*)$/

const scoreField = (field: string, needle: string, weight: number): number => {
  if (!field || !needle) return 0
  if (field === needle) return weight + 30
  if (field.startsWith(needle)) return weight + 20
  if (field.includes(needle)) return weight
  return 0
}

export const createIndexedShipMatcher = (query: string): IndexedShipMatcher => {
  const trimmed = query.trim()
  if (!trimmed) return alwaysMatchIndexed

  const regexMatch = trimmed.match(REGEX_QUERY_RE)
  if (regexMatch) {
    try {
      const re = new RegExp(regexMatch[1], regexMatch[2])
      return (entry) => {
        const tests = [
          { value: entry.localizedName, weight: 100 },
          { value: entry.ship.api_name, weight: 90 },
          { value: entry.ship.api_yomi ?? '', weight: 70 },
          { value: entry.ship.hiragana, weight: 70 },
          { value: entry.ship.romaji, weight: 60 },
        ]
        for (const item of tests) {
          if (!item.value) continue
          re.lastIndex = 0
          if (re.test(item.value)) return item.weight
        }
        return 0
      }
    } catch {
      // Fall through to case-insensitive substring matching.
    }
  }

  const lowerQuery = trimmed.toLowerCase()
  const hiraQuery = toHiragana(trimmed).toLowerCase()
  const romajiQuery = toRomaji(trimmed).toLowerCase()
  const queryForms = Array.from(
    new Set([lowerQuery, hiraQuery, romajiQuery].filter(Boolean)),
  )
  const isDigitsOnly = /^\d+$/.test(trimmed)

  return (entry) => {
    let best = 0
    for (const q of queryForms) {
      if (entry.localizedLower) {
        best = Math.max(best, scoreField(entry.localizedLower, q, 100))
      }
      best = Math.max(best, scoreField(entry.rawLower, q, 95))
      if (entry.localizedHiraLower) {
        best = Math.max(best, scoreField(entry.localizedHiraLower, q, 85))
      }
      if (entry.yomiLower) {
        best = Math.max(best, scoreField(entry.yomiLower, q, 80))
      }
      if (entry.hiraganaLower) {
        best = Math.max(best, scoreField(entry.hiraganaLower, q, 80))
      }
      if (entry.localizedRomajiLower) {
        best = Math.max(best, scoreField(entry.localizedRomajiLower, q, 70))
      }
      if (entry.romajiLower) {
        best = Math.max(best, scoreField(entry.romajiLower, q, 70))
      }
    }

    if (isDigitsOnly && entry.sortRaw) {
      best = Math.max(
        best,
        scoreField(entry.sortRaw, trimmed, 60),
        scoreField(entry.sortPadded, trimmed, 55),
      )
    }

    return best
  }
}

// Convenience wrapper for standalone candidate matching (tests and utilities).
export const createShipNameMatcher = (query: string): ShipNameMatcher => {
  const matcher = createIndexedShipMatcher(query)
  return (candidate) => {
    const localizedName = candidate.localizedName ?? ''
    const rawLower = candidate.api_name.toLowerCase()
    const localizedLower = localizedName.toLowerCase()
    const needsLocalizedTranslit =
      Boolean(localizedLower) &&
      localizedLower !== rawLower &&
      hasNonAscii(localizedName)
    const sortRaw =
      typeof candidate.api_sortno === 'number'
        ? String(candidate.api_sortno)
        : ''

    return matcher({
      ship: {
        api_id: 0,
        api_name: candidate.api_name,
        api_yomi: candidate.api_yomi,
        api_sortno: candidate.api_sortno,
        romaji: candidate.romaji,
        hiragana: candidate.hiragana,
        hasHourlyVoice: false,
      },
      localizedName,
      localizedLower,
      rawLower,
      yomiLower: (candidate.api_yomi ?? '').toLowerCase(),
      hiraganaLower: candidate.hiragana.toLowerCase(),
      romajiLower: candidate.romaji.toLowerCase(),
      localizedHiraLower: needsLocalizedTranslit
        ? toHiragana(localizedName).toLowerCase()
        : '',
      localizedRomajiLower: needsLocalizedTranslit
        ? toRomaji(localizedName).toLowerCase()
        : '',
      sortRaw,
      sortPadded: sortRaw ? sortRaw.padStart(4, '0') : '',
    })
  }
}
