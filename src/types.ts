export type ShipCategoryId =
  | 'all'
  | 'BB'
  | 'CV'
  | 'CA'
  | 'CL'
  | 'DD'
  | 'SS'
  | 'DE'
  | 'Auxiliary'

export interface ShipCategory {
  readonly id: readonly number[]
  readonly name: Exclude<ShipCategoryId, 'all'>
}

// Ship type (api_stype) groupings matching legacy plugin-secretary categories.
export const SHIP_CATEGORIES: readonly ShipCategory[] = [
  { id: [8, 9, 10, 12], name: 'BB' },
  { id: [7, 11, 18], name: 'CV' },
  { id: [5, 6], name: 'CA' },
  { id: [3, 4, 21], name: 'CL' },
  { id: [2], name: 'DD' },
  { id: [13, 14], name: 'SS' },
  { id: [1], name: 'DE' },
  { id: [15, 16, 17, 19, 20, 22], name: 'Auxiliary' },
]

export const SHIP_CATEGORY_MAP: Readonly<Record<string, readonly number[]>> =
  Object.fromEntries(SHIP_CATEGORIES.map((cat) => [cat.name, cat.id]))

export interface ShipVoiceEntry {
  api_id: number
  api_sortno?: number
  api_name: string
  api_yomi?: string
  api_stype?: number
  api_ctype?: number
  api_aftershipid?: string
  api_voicef?: number
  api_filename?: string
  romaji: string
  hiragana: string
  hasHourlyVoice: boolean
}

export type NotificationVoiceType =
  | 'construction'
  | 'repair'
  | 'expedition'
  | 'morale'

export type VoiceConfigKey =
  | 'poi.notify.construction.audio'
  | 'poi.notify.expedition.audio'
  | 'poi.notify.repair.audio'
  | 'poi.notify.morale.audio'
  | 'plugin.prophet.notify.damagedAudio'

export interface PluginContext {
  readonly packageName?: string
  readonly signal?: AbortSignal
  onDispose?: (dispose: () => unknown) => void
}

export interface SchedulerOptions {
  time?: number
  interval?: number
  allowImmediate?: boolean
}

export interface HourlyNotifyOptions {
  time?: number
  force?: boolean
  state?: import('views/utils/selectors').IState
  notify?: (msg: string | null, options?: { type?: string; audio?: string }) => void
  config?: {
    get: <T = any>(path: string, defaultValue?: T) => T
  }
}
