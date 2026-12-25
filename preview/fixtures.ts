export interface FixtureOptions {
  pluginConfig?: {
    ship?: number
    hourly_voice_enable?: boolean
  }
  muted?: boolean
  serverIp?: string | null
  flagshipId?: number
}

const makeShip = (overrides: Record<string, any>) => ({
  api_id: 0,
  api_sortno: 0,
  api_name: '',
  api_yomi: '',
  api_stype: 0,
  api_ctype: 0,
  api_aftershipid: '0',
  api_voicef: 0,
  api_slot_num: 0,
  api_backs: 0,
  api_afterlv: 0,
  api_fuel_max: 0,
  api_bull_max: 0,
  api_leng: 0,
  api_soku: 0,
  api_taik: [0, 0],
  api_souk: [0, 0],
  api_houg: [0, 0],
  api_raig: [0, 0],
  api_tyku: [0, 0],
  api_luck: [0, 0],
  api_maxeq: [0, 0, 0, 0, 0],
  api_buildtime: 0,
  api_broken: [0, 0, 0, 0],
  api_powup: [0, 0, 0, 0],
  api_getmes: '',
  api_afterfuel: 0,
  api_afterbull: 0,
  ...overrides,
})

const BASE_SHIPS: Record<string, any> = {
  9: makeShip({
    api_id: 9,
    api_sortno: 11,
    api_name: '吹雪',
    api_yomi: 'ふぶき',
    api_stype: 2,
    api_ctype: 12,
    api_aftershipid: '201',
    api_voicef: 1,
  }),
  201: makeShip({
    api_id: 201,
    api_sortno: 111,
    api_name: '吹雪改',
    api_yomi: 'ふぶき',
    api_stype: 2,
    api_ctype: 12,
    api_aftershipid: '426',
    api_voicef: 2,
  }),
  426: makeShip({
    api_id: 426,
    api_sortno: 226,
    api_name: '吹雪改二',
    api_yomi: 'ふぶき',
    api_stype: 2,
    api_ctype: 12,
    api_aftershipid: '0',
    api_voicef: 3,
  }),
  195: makeShip({
    api_id: 195,
    api_sortno: 195,
    api_name: '綾波改二',
    api_yomi: 'あやなみ',
    api_stype: 2,
    api_ctype: 1,
    api_aftershipid: '0',
    api_voicef: 4,
  }),
  158: makeShip({
    api_id: 158,
    api_sortno: 158,
    api_name: '川内改二',
    api_yomi: 'せんだい',
    api_stype: 3,
    api_ctype: 16,
    api_aftershipid: '0',
    api_voicef: 3,
  }),
  67: makeShip({
    api_id: 67,
    api_sortno: 67,
    api_name: '愛宕',
    api_yomi: 'あたご',
    api_stype: 5,
    api_ctype: 8,
    api_aftershipid: '0',
    api_voicef: 0,
  }),
  78: makeShip({
    api_id: 78,
    api_sortno: 78,
    api_name: '金剛',
    api_yomi: 'こんごう',
    api_stype: 8,
    api_ctype: 6,
    api_aftershipid: '591',
    api_voicef: 2,
  }),
  591: makeShip({
    api_id: 591,
    api_sortno: 391,
    api_name: '金剛改二丙',
    api_yomi: 'こんごう',
    api_stype: 8,
    api_ctype: 6,
    api_aftershipid: '0',
    api_voicef: 7,
  }),
  131: makeShip({
    api_id: 131,
    api_sortno: 131,
    api_name: '大和',
    api_yomi: 'やまと',
    api_stype: 9,
    api_ctype: 37,
    api_aftershipid: '911',
    api_voicef: 3,
  }),
  911: makeShip({
    api_id: 911,
    api_sortno: 511,
    api_name: '大和改二',
    api_yomi: 'やまと',
    api_stype: 9,
    api_ctype: 37,
    api_aftershipid: '0',
    api_voicef: 3,
  }),
  110: makeShip({
    api_id: 110,
    api_sortno: 110,
    api_name: '翔鶴',
    api_yomi: 'しょうかく',
    api_stype: 11,
    api_ctype: 33,
    api_aftershipid: '288',
    api_voicef: 1,
  }),
  288: makeShip({
    api_id: 288,
    api_sortno: 288,
    api_name: '翔鶴改',
    api_yomi: 'しょうかく',
    api_stype: 11,
    api_ctype: 33,
    api_aftershipid: '461',
    api_voicef: 2,
  }),
  461: makeShip({
    api_id: 461,
    api_sortno: 361,
    api_name: '翔鶴改二',
    api_yomi: 'しょうかく',
    api_stype: 11,
    api_ctype: 33,
    api_aftershipid: '466',
    api_voicef: 3,
  }),
  466: makeShip({
    api_id: 466,
    api_sortno: 366,
    api_name: '翔鶴改二甲',
    api_yomi: 'しょうかく',
    api_stype: 18,
    api_ctype: 33,
    api_aftershipid: '461',
    api_voicef: 3,
  }),
  123: makeShip({
    api_id: 123,
    api_sortno: 123,
    api_name: '伊19',
    api_yomi: 'い19',
    api_stype: 13,
    api_ctype: 40,
    api_aftershipid: '0',
    api_voicef: 1,
  }),
  524: makeShip({
    api_id: 524,
    api_sortno: 324,
    api_name: '択捉',
    api_yomi: 'えとろふ',
    api_stype: 1,
    api_ctype: 74,
    api_aftershipid: '0',
    api_voicef: 2,
  }),
  182: makeShip({
    api_id: 182,
    api_sortno: 182,
    api_name: '明石',
    api_yomi: 'あかし',
    api_stype: 19,
    api_ctype: 49,
    api_aftershipid: '187',
    api_voicef: 3,
  }),
  187: makeShip({
    api_id: 187,
    api_sortno: 187,
    api_name: '明石改',
    api_yomi: 'あかし',
    api_stype: 19,
    api_ctype: 49,
    api_aftershipid: '0',
    api_voicef: 3,
  }),
  // Enemy abyssal entry without api_sortno: must be excluded from ourShipsSelector.
  1501: makeShip({
    api_id: 1501,
    api_sortno: 0,
    api_name: '駆逐イ級',
    api_yomi: '-',
    api_stype: 2,
    api_ctype: 0,
    api_aftershipid: '0',
    api_voicef: 0,
  }),
}

const makeGraphs = (ships: Record<string, any>) => {
  const graphs: Record<string, any> = {}
  for (const ship of Object.values(ships)) {
    graphs[ship.api_id] = {
      api_id: ship.api_id,
      api_filename: `mockship${ship.api_id}`,
    }
  }
  return graphs
}

export const createSecretaryState = (options: FixtureOptions = {}): any => {
  const $ships = structuredClone(BASE_SHIPS)
  const $graphs = makeGraphs($ships)
  const flagshipMstId = options.flagshipId ?? 426

  return {
    const: {
      $ships,
      $graphs,
      $shipgraph: Object.values($graphs),
    },
    info: {
      fleets: [
        {
          api_id: 1,
          api_name: '第1艦隊',
          api_ship: [1, 2, -1, -1, -1, -1],
        },
      ],
      ships: {
        1: { api_id: 1, api_ship_id: flagshipMstId, api_lv: 99 },
        2: { api_id: 2, api_ship_id: 131, api_lv: 88 },
      },
      server: {
        ip: options.serverIp === undefined ? 'w01y.kancolle-server.com' : options.serverIp,
        id: 1,
        name: '横須賀鎮守府',
      },
    },
    config: {
      poi: {
        content: {
          muted: options.muted ?? false,
        },
      },
      plugin: {
        secretary: {
          ship: options.pluginConfig?.ship ?? 0,
          hourly_voice_enable: options.pluginConfig?.hourly_voice_enable ?? false,
        },
      },
    },
  }
}

export const createEmptyState = () => ({
  const: {
    $ships: {},
    $graphs: {},
    $shipgraph: [],
  },
  info: {
    fleets: [],
    ships: {},
    server: { ip: null, id: null, name: null },
  },
  config: {
    poi: { content: { muted: false } },
    plugin: { secretary: { ship: 0, hourly_voice_enable: false } },
  },
})

const STYPES_FOR_ROSTER = [1, 2, 3, 5, 7, 8, 9, 11, 13, 18, 19, 22]

export const createFullRosterState = (extraCount = 860): any => {
  const base = createSecretaryState()
  const $ships = { ...base.const.$ships }
  const $graphs = { ...base.const.$graphs }

  for (let i = 0; i < extraCount; i += 1) {
    const id = 2000 + i
    const stype = STYPES_FOR_ROSTER[i % STYPES_FOR_ROSTER.length]
    const hasHourly = i % 3 === 0
    $ships[id] = {
      api_id: id,
      api_sortno: 600 + i,
      api_name: `艦娘${String(i + 1).padStart(3, '0')}`,
      api_yomi: `かんむす${String(i + 1).padStart(3, '0')}`,
      api_stype: stype,
      api_ctype: 100 + Math.floor(i / 4),
      api_aftershipid: '0',
      api_voicef: hasHourly ? 2 : 0,
    }
    $graphs[id] = {
      api_id: id,
      api_filename: `mockship${id}`,
    }
  }

  return {
    ...base,
    const: {
      $ships,
      $graphs,
      $shipgraph: Object.values($graphs),
    },
  }
}
