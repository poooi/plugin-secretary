declare module 'views/components/etc/window-env' {
  import type { Context } from 'react'

  export const WindowEnv: Context<{ window: Window }>
}

declare module 'views/env-parts/i18next' {
  import type { i18n } from 'i18next'

  const i18nextInstance: i18n
  export default i18nextInstance
}

declare module 'views/components/etc/overlay' {
  export { Tooltip, Popover, Dialog } from '@blueprintjs/core'
}

declare module 'views/create-store' {
  import type { Store } from 'redux'
  import type { IState } from 'views/utils/selectors'

  export const store: Store<IState>
  export const getStore: {
    (): IState
    (path: string): any
  }
}

declare module 'views/utils/selectors' {
  import type { APIShip, APIDeckPort } from 'kcsapi/api_port/port/response'
  import type {
    APIMstShip,
    APIMstShipgraph,
  } from 'kcsapi/api_start2/getData/response'
  import type { Selector } from 'reselect'

  export interface Dictionary<T> {
    [index: string]: T
  }

  export interface IServerState {
    ip: string | null
    id?: number | null
    name?: string | null
  }

  export interface IConstState {
    $ships?: Dictionary<APIMstShip>
    $graphs?: Dictionary<APIMstShipgraph>
    $shipgraph?: APIMstShipgraph[]
  }

  export interface IInfoState {
    ships?: Dictionary<APIShip>
    fleets?: Array<APIDeckPort | undefined>
    server?: IServerState
  }

  export interface IState {
    const?: IConstState
    info?: IInfoState
    config?: any
  }

  export const configSelector: Selector<IState, any, []>
  export const constSelector: Selector<IState, IConstState | undefined, []>
  export const shipsSelector: Selector<
    IState,
    Dictionary<APIShip> | undefined,
    []
  >
  export const fleetsSelector: Selector<
    IState,
    Array<APIDeckPort | undefined> | undefined,
    []
  >
  export const stateSelector: Selector<IState, IState, []>
}
