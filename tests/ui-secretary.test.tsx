// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import React from 'react'
import { I18nextProvider } from 'react-i18next'
import { Provider } from 'react-redux'
import { legacy_createStore } from 'redux'
import { ThemeProvider } from 'styled-components'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { poiSelectors } from './helpers/host'

vi.mock('views/utils/selectors', () => poiSelectors)
vi.mock('views/components/etc/overlay', async () => {
  const bp = await import('@blueprintjs/core')
  return { Dialog: bp.Dialog, Popover: bp.Popover, Tooltip: bp.Tooltip }
})
vi.mock('views/components/etc/window-env', () => ({
  WindowEnv: React.createContext({ window }),
}))
vi.mock('views/env-parts/i18next', async () => {
  const mod = await import('../preview/i18n')
  return { default: mod.i18n }
})

import { createEmptyState, createSecretaryState } from '../preview/fixtures'
import { i18n, setLanguage } from '../preview/i18n'
import { defaultTheme } from '../preview/scenario'
import { SecretaryApp } from '../src/views'
import { voiceSyncManager } from '../src/voice'

const renderApp = (initialState: Record<string, any> = createSecretaryState()) => {
  voiceSyncManager.abort()
  const configCalls: Array<[string, unknown]> = []
  const notifyCalls: Array<[string | null, unknown]> = []

  const reducer = (state: any = initialState, action: any) => {
    if (action.type === 'TEST/SET_CONFIG') {
      const config = structuredClone(state.config ?? {})
      const keys = action.path.split('.')
      let cur = config
      for (let i = 0; i < keys.length - 1; i += 1) {
        if (cur[keys[i]] == null || typeof cur[keys[i]] !== 'object') {
          cur[keys[i]] = {}
        }
        cur = cur[keys[i]]
      }
      if (action.value === undefined) delete cur[keys[keys.length - 1]]
      else cur[keys[keys.length - 1]] = action.value
      return { ...state, config }
    }
    return state
  }

  const store = legacy_createStore(reducer)
  window.config = {
    get: (path, fallback) =>
      path
        .split('.')
        .reduce((acc: any, key) => (acc == null ? acc : acc[key]), store.getState().config) ??
      fallback,
    set: (path, value) => {
      configCalls.push([path, value])
      store.dispatch({ type: 'TEST/SET_CONFIG', path, value })
    },
  }
  window.getStore = () => store.getState()
  window.notify = (msg, opts) => {
    notifyCalls.push([msg, opts])
  }

  const utils = render(
    <Provider store={store}>
      <I18nextProvider i18n={i18n}>
        <ThemeProvider theme={defaultTheme}>
          <SecretaryApp />
        </ThemeProvider>
      </I18nextProvider>
    </Provider>,
  )

  return { ...utils, store, configCalls, notifyCalls }
}

const origOffsetHeight = Object.getOwnPropertyDescriptor(
  window.HTMLElement.prototype,
  'offsetHeight',
)
const origOffsetWidth = Object.getOwnPropertyDescriptor(
  window.HTMLElement.prototype,
  'offsetWidth',
)
const origClientHeight = Object.getOwnPropertyDescriptor(
  window.HTMLElement.prototype,
  'clientHeight',
)
const origClientWidth = Object.getOwnPropertyDescriptor(
  window.HTMLElement.prototype,
  'clientWidth',
)
const origGetBoundingClientRect = window.HTMLElement.prototype.getBoundingClientRect
const origResizeObserver = window.ResizeObserver

const restoreDescriptor = (
  key: string,
  desc: PropertyDescriptor | undefined,
) => {
  if (desc) {
    Object.defineProperty(window.HTMLElement.prototype, key, desc)
  } else {
    delete (window.HTMLElement.prototype as any)[key]
  }
}

describe('SecretaryApp jsdom integration', () => {
  beforeEach(() => {
    Object.defineProperty(window.HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get: () => 340,
    })
    Object.defineProperty(window.HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get: () => 320,
    })
    Object.defineProperty(window.HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get: () => 340,
    })
    Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => 320,
    })
    window.HTMLElement.prototype.getBoundingClientRect = function () {
      return {
        bottom: 34,
        height: 34,
        left: 0,
        right: 320,
        top: 0,
        width: 320,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }
    }
    window.ResizeObserver = class ResizeObserverStub {
      private cb: ResizeObserverCallback
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb
      }
      observe(target: Element) {
        this.cb(
          [
            {
              target,
              contentRect: { height: 340, width: 320 } as DOMRectReadOnly,
              borderBoxSize: [],
              contentBoxSize: [],
              devicePixelContentBoxSize: [],
            },
          ],
          this,
        )
      }
      unobserve() {}
      disconnect() {}
    }
    setLanguage('en-US')
    vi.spyOn(window, 'fetch').mockResolvedValue({ ok: true } as Response)
  })

  afterEach(() => {
    cleanup()
    voiceSyncManager.restoreConfig()
    restoreDescriptor('offsetHeight', origOffsetHeight)
    restoreDescriptor('offsetWidth', origOffsetWidth)
    restoreDescriptor('clientHeight', origClientHeight)
    restoreDescriptor('clientWidth', origClientWidth)
    window.HTMLElement.prototype.getBoundingClientRect = origGetBoundingClientRect
    window.ResizeObserver = origResizeObserver
    vi.restoreAllMocks()
  })

  it('renders current flagship secretary, remodel chain, and voice test buttons', () => {
    const { notifyCalls } = renderApp()
    expect(screen.getByRole('heading', { name: 'Fubuki Kai Ni' })).toBeTruthy()
    expect(screen.getByText('Current secretary')).toBeTruthy()

    const chips = document.querySelectorAll('[data-remodel-ship-id]')
    expect(chips.length).toBe(3)

    fireEvent.click(screen.getByRole('button', { name: 'Construction' }))
    fireEvent.click(screen.getByRole('button', { name: 'Hourly Voice' }))
    expect(notifyCalls.length).toBe(2)
    expect(notifyCalls[0]?.[0]).toBeNull()
    expect((notifyCalls[0]?.[1] as any)?.type).toBe('construction')
    expect(String((notifyCalls[0]?.[1] as any)?.audio ?? '')).toContain(
      'https://w01y.kancolle-server.com/kcs/sound/kcmockship426/',
    )
  })

  it('disables hourly voice test for ships without hourly voice (api_voicef=4)', () => {
    renderApp(createSecretaryState({ pluginConfig: { ship: 195 } }))
    expect(screen.getByRole('heading', { name: 'Ayanami Kai Ni' })).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Hourly Voice' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
    expect(
      screen.getByText('Hourly voice is not available for this ship'),
    ).toBeTruthy()
  })

  it('switches remodel form, toggles hourly voice checkbox, and resets to flagship', () => {
    const { configCalls } = renderApp(
      createSecretaryState({ pluginConfig: { ship: 9 } }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Fubuki Kai' }))
    expect(configCalls).toContainEqual(['plugin.secretary.ship', 201])

    const checkbox = screen.getByRole('checkbox')
    fireEvent.click(checkbox)
    expect(configCalls).toContainEqual([
      'plugin.secretary.hourly_voice_enable',
      true,
    ])

    fireEvent.click(screen.getByRole('button', { name: 'Follow flagship' }))
    expect(configCalls).toContainEqual(['plugin.secretary.ship', 0])
  })

  it('disables audition buttons when ship lacks api_filename to avoid playing stale audio (Codex R2 #8)', () => {
    const state = createSecretaryState({ pluginConfig: { ship: 426 } })
    delete state.const.$graphs[426]
    state.const.$shipgraph = state.const.$shipgraph.filter(
      (entry: any) => entry.api_id !== 426,
    )
    renderApp(state)
    expect(
      (screen.getByRole('button', { name: 'Construction' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
    expect(
      (screen.getByRole('button', { name: 'Hourly Voice' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
  })

  it('shows Not logged in empty state with disabled test buttons', () => {
    renderApp(createEmptyState())
    expect(screen.getByRole('heading', { name: 'Not logged in' })).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Construction' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
  })

  it('opens ship picker popover, searches, and selects a ship', async () => {
    const { configCalls } = renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Select secretary' }))

    await waitFor(() => {
      expect(document.querySelector('[data-ship-picker-panel]')).toBeTruthy()
    })

    const search = screen.getByRole('textbox', { name: 'Search' })
    await act(async () => {
      fireEvent.change(search, { target: { value: 'yamato' } })
    })

    expect(screen.getByRole('option', { name: /Yamato Kai Ni/ })).toBeTruthy()
    // Selecting a ship should record the config update and close the popover.
    fireEvent.click(screen.getByRole('option', { name: /Yamato Kai Ni/ }))
    expect(configCalls).toContainEqual(['plugin.secretary.ship', 911])
  })
})
