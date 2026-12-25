import { Classes } from '@blueprintjs/core'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import {
  createEmptyState,
  createFullRosterState,
  createSecretaryState,
} from '../preview/fixtures'
import { getEnvironment } from '../preview/scenario'
import { SecretaryApp } from '../src/views'

const meta = {
  title: 'Secretary/Overview',
  component: SecretaryApp,
  parameters: {
    secretary: {
      dimensions: { width: 520, height: 420 },
    },
  },
} satisfies Meta<typeof SecretaryApp>

export default meta
type Story = StoryObj<typeof meta>

const assertShipListGeometry = async () => {
  await waitFor(async () => {
    const scrollEl = document.querySelector<HTMLElement>(
      '[data-ship-list-scroll]',
    )
    await expect(scrollEl).toBeTruthy()
    const viewportRect = scrollEl!.getBoundingClientRect()
    const rows = Array.from(
      scrollEl!.querySelectorAll<HTMLElement>('[data-ship-id]'),
    ).sort(
      (a, b) =>
        Number(a.getAttribute('data-index')) -
        Number(b.getAttribute('data-index')),
    )
    await expect(rows.length).toBeGreaterThan(3)
    for (let i = 0; i < rows.length - 1; i += 1) {
      const currentRect = rows[i].getBoundingClientRect()
      const nextRect = rows[i + 1].getBoundingClientRect()
      const gap = nextRect.top - currentRect.bottom
      await expect(gap).toBeGreaterThanOrEqual(-0.5)
      await expect(gap).toBeLessThanOrEqual(1.5)
    }
    // Verify mounted rows actually cover the visible viewport (no frozen/blank list).
    const firstRect = rows[0].getBoundingClientRect()
    const lastRect = rows[rows.length - 1].getBoundingClientRect()
    await expect(firstRect.top).toBeLessThanOrEqual(viewportRect.top + 2)
    await expect(lastRect.bottom).toBeGreaterThanOrEqual(
      viewportRect.bottom - 2,
    )
  })
}

export const DefaultDark: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole('heading', { name: 'Fubuki Kai Ni' }),
    ).toBeTruthy()
    await expect(document.body.classList.contains(Classes.DARK)).toBe(true)
    await expect(canvas.getByText('Current secretary')).toBeTruthy()
    await expect(canvas.getByRole('button', { name: 'Hourly Voice' })).toBeEnabled()
  },
}

export const LightTheme: Story = {
  parameters: {
    secretary: {
      theme: 'light',
      state: createSecretaryState(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole('heading', { name: 'Fubuki Kai Ni' }),
    ).toBeTruthy()
    await expect(document.body.classList.contains(Classes.DARK)).toBe(false)
  },
}

export const NarrowLayout: Story = {
  parameters: {
    secretary: {
      dimensions: { width: 340, height: 520 },
      state: createSecretaryState({ pluginConfig: { ship: 461 } }),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole('heading', { name: 'Shoukaku Kai Ni' }),
    ).toBeTruthy()
    const root = canvasElement.querySelector('#secretary') as HTMLElement
    await expect(root).toBeTruthy()
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth + 2)
  },
}

export const WideLayout: Story = {
  parameters: {
    secretary: {
      dimensions: { width: 800, height: 480 },
      state: createSecretaryState(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole('heading', { name: 'Fubuki Kai Ni' }),
    ).toBeTruthy()
    const root = canvasElement.querySelector('#secretary') as HTMLElement
    await expect(root.getBoundingClientRect().width).toBeGreaterThanOrEqual(790)
  },
}

export const EmptyData: Story = {
  parameters: {
    secretary: {
      state: createEmptyState(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole('heading', { name: 'Not logged in' }),
    ).toBeTruthy()
    await expect(canvas.getByRole('button', { name: 'Construction' })).toBeDisabled()
    await expect(canvas.getByRole('button', { name: 'Hourly Voice' })).toBeDisabled()
  },
}

export const PinnedShipWithRemodelChain: Story = {
  parameters: {
    secretary: {
      state: createSecretaryState({ pluginConfig: { ship: 9 } }),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const env = getEnvironment()
    await expect(
      await canvas.findByRole('heading', { name: 'Fubuki' }),
    ).toBeTruthy()
    await expect(
      canvas.getByText('Hourly voice is not available for this ship'),
    ).toBeTruthy()

    const kaiNiChip = canvas.getByRole('button', { name: 'Fubuki Kai Ni' })
    await userEvent.click(kaiNiChip)
    await waitFor(async () => {
      await expect(env.configCalls).toContainEqual(['plugin.secretary.ship', 426])
      await expect(
        canvas.getByRole('heading', { name: 'Fubuki Kai Ni' }),
      ).toBeTruthy()
    })
  },
}

export const CircularRemodelChain: Story = {
  parameters: {
    secretary: {
      state: createSecretaryState({ pluginConfig: { ship: 461 } }),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole('heading', { name: 'Shoukaku Kai Ni' }),
    ).toBeTruthy()
    const chips = canvasElement.querySelectorAll('[data-remodel-ship-id]')
    await expect(chips.length).toBe(4)
  },
}

export const VoiceTestControls: Story = {
  parameters: {
    secretary: {
      state: createSecretaryState({ muted: false }),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const env = getEnvironment()
    await expect(
      await canvas.findByRole('heading', { name: 'Fubuki Kai Ni' }),
    ).toBeTruthy()

    const checkbox = canvas.getByRole('checkbox')
    await userEvent.click(checkbox)
    await waitFor(() => {
      expect(env.configCalls).toContainEqual([
        'plugin.secretary.hourly_voice_enable',
        true,
      ])
    })

    await userEvent.click(canvas.getByRole('button', { name: 'Construction' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Hourly Voice' }))
    await waitFor(() => {
      expect(env.notifyCalls.length).toBe(2)
      expect(env.notifyCalls[0][1]?.type).toBe('construction')
      expect(String(env.notifyCalls[0][1]?.audio ?? '')).toContain(
        'https://w01y.kancolle-server.com/kcs/sound/kcmockship426/',
      )
      expect(String(env.notifyCalls[1][1]?.audio ?? '')).toContain(
        'https://w01y.kancolle-server.com/kcs/sound/kcmockship426/',
      )
    })
  },
}

export const LocalizedChinese: Story = {
  parameters: {
    secretary: {
      language: 'zh-CN',
      state: createSecretaryState(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole('heading', { name: '吹雪改二' }),
    ).toBeTruthy()
    await expect(canvas.getByText('当前秘书舰')).toBeTruthy()
    await expect(canvas.getByText('建造')).toBeTruthy()
  },
}

export const LocalizedJapanese: Story = {
  parameters: {
    secretary: {
      language: 'ja-JP',
      state: createSecretaryState(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole('heading', { name: '吹雪改二' }),
    ).toBeTruthy()
    await expect(canvas.getByText('現在の秘書艦')).toBeTruthy()
    await expect(canvas.getByText('建造')).toBeTruthy()
  },
}

export const LocalizedKorean: Story = {
  parameters: {
    secretary: {
      language: 'ko-KR',
      state: createSecretaryState(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole('heading', { name: '후부키 개2' }),
    ).toBeTruthy()
    await expect(canvas.getByText('현재 비서함')).toBeTruthy()
    await expect(canvas.getByText('건조')).toBeTruthy()
  },
}

export const HostLiveFlagshipUpdate: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const env = getEnvironment()
    await expect(
      await canvas.findByRole('heading', { name: 'Fubuki Kai Ni' }),
    ).toBeTruthy()

    const nextState = structuredClone(env.store.getState()) as Record<string, any>
    nextState.info.ships[1].api_ship_id = 911
    env.store.dispatch({ type: 'TEST/REPLACE', state: nextState })

    await waitFor(async () => {
      await expect(
        canvas.getByRole('heading', { name: 'Yamato Kai Ni' }),
      ).toBeTruthy()
    })
  },
}

export const FullRosterPicker: Story = {
  parameters: {
    secretary: {
      dimensions: { width: 520, height: 520 },
      state: createFullRosterState(860),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const env = getEnvironment()

    await userEvent.click(
      canvas.getByRole('button', { name: 'Select secretary' }),
    )

    const body = within(document.body)
    await waitFor(async () => {
      await expect(document.querySelector('[data-ship-picker-panel]')).toBeTruthy()
    })

    // Virtualization keeps mounted row count well below the ~878-ship roster.
    const renderedRows = document.querySelectorAll('[data-ship-id]').length
    await expect(renderedRows).toBeGreaterThan(5)
    await expect(renderedRows).toBeLessThan(60)
    await assertShipListGeometry()

    // Deep-scroll regression checks (50%, 90%, and end of list).
    const scrollEl = document.querySelector(
      '[data-ship-list-scroll]',
    ) as HTMLElement
    await expect(scrollEl).toBeTruthy()
    const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight
    await expect(maxScroll).toBeGreaterThan(1000)
    for (const [ratio, minIndex, maxIndex] of [
      [0.5, 350, 520],
      [0.9, 700, 840],
      [1, 860, 877],
    ] as const) {
      scrollEl.scrollTop = Math.round(scrollEl.scrollHeight * ratio)
      scrollEl.dispatchEvent(new Event('scroll'))
      await waitFor(async () => {
        const expected = Math.min(maxScroll, Math.round(scrollEl.scrollHeight * ratio))
        await expect(scrollEl.scrollTop).toBeGreaterThanOrEqual(expected - 40)
        await expect(scrollEl.scrollTop).toBeLessThanOrEqual(expected + 40)
        const mountedIndices = Array.from(
          scrollEl.querySelectorAll<HTMLElement>('[data-index]'),
        ).map((el) => Number(el.getAttribute('data-index')))
        await expect(Math.max(...mountedIndices)).toBeGreaterThanOrEqual(minIndex)
        await expect(Math.min(...mountedIndices)).toBeLessThanOrEqual(maxIndex)
      })
      await assertShipListGeometry()
    }
    // At the end of the ~878-ship list, the final row must be rendered and clickable.
    const lastRow = scrollEl.querySelector('[data-index="877"]') as HTMLElement | null
    await expect(lastRow).toBeTruthy()
    const lastRowRect = lastRow!.getBoundingClientRect()
    const scrollRect = scrollEl.getBoundingClientRect()
    await expect(lastRowRect.bottom).toBeLessThanOrEqual(scrollRect.bottom + 2)

    // Filter by category (BB) — scroll resets to 0 and Kongou appears at the top.
    await userEvent.click(body.getByRole('tab', { name: 'BB' }))
    await waitFor(async () => {
      await expect(scrollEl.scrollTop).toBe(0)
      await expect(body.getByRole('option', { name: /Kongou Kai Ni C/ })).toBeTruthy()
    })

    // Keyboard navigation across category tabs and into virtualized ship list.
    const bbTab = body.getByRole('tab', { name: 'BB' })
    bbTab.focus()
    await userEvent.keyboard('{Home}')
    await waitFor(async () => {
      await expect(body.getByRole('tab', { name: 'All' }).getAttribute('aria-selected')).toBe('true')
    })

    // Empty search -> Clear recovery.
    const searchInput = body.getByRole('textbox', { name: 'Search' })
    await userEvent.type(searchInput, 'zzzzzz-nonexistent')
    await waitFor(async () => {
      await expect(body.getByText('No matching ships')).toBeTruthy()
    })
    await userEvent.click(within(scrollEl).getByRole('button', { name: 'Clear' }))
    await waitFor(async () => {
      await expect(document.querySelectorAll('[data-ship-id]').length).toBeGreaterThan(5)
    })

    // Verify ArrowDown moves real DOM focus from search input -> row 0 -> row 1.
    searchInput.focus()
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(async () => {
      await expect(
        (document.activeElement as HTMLElement | null)?.getAttribute('data-index'),
      ).toBe('0')
    })
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(async () => {
      await expect(
        (document.activeElement as HTMLElement | null)?.getAttribute('data-index'),
      ).toBe('1')
    })

    // Search by romaji and select a ship (verifies popover closes + config updates).
    await userEvent.type(searchInput, 'shoukaku')
    await waitFor(async () => {
      await expect(
        body.getByRole('option', { name: /Shoukaku Kai Ni A/ }),
      ).toBeTruthy()
    })

    await userEvent.click(body.getByRole('option', { name: /Shoukaku Kai Ni A/ }))
    await waitFor(async () => {
      await expect(env.configCalls).toContainEqual(['plugin.secretary.ship', 466])
      await expect(document.querySelector('[data-ship-picker-panel]')).toBeNull()
      await expect(
        canvas.getByRole('heading', { name: 'Shoukaku Kai Ni A' }),
      ).toBeTruthy()
    })
  },
}

export const ShortViewportPicker: Story = {
  parameters: {
    secretary: {
      dimensions: { width: 420, height: 260 },
      state: createFullRosterState(60),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      canvas.getByRole('button', { name: 'Select secretary' }),
    )
    await waitFor(async () => {
      const panel = document.querySelector(
        '[data-ship-picker-panel]',
      ) as HTMLElement | null
      await expect(panel).toBeTruthy()
      const panelRect = panel!.getBoundingClientRect()
      await expect(panelRect.top).toBeGreaterThanOrEqual(0)
      await expect(panelRect.bottom).toBeLessThanOrEqual(window.innerHeight + 1)
      const bodyEl = panel!.querySelector(
        '[data-ship-list-scroll]',
      ) as HTMLElement | null
      await expect(bodyEl).toBeTruthy()
      await expect(bodyEl!.clientHeight).toBeGreaterThan(0)
      await expect(bodyEl!.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        panelRect.bottom + 1,
      )
      bodyEl!.scrollTop = bodyEl!.scrollHeight
      bodyEl!.dispatchEvent(new Event('scroll'))
      await assertShipListGeometry()
    })
  },
}
