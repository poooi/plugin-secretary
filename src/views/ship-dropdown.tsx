import {
  Button,
  Icon,
  InputGroup,
  Intent,
  NonIdealState,
  Tag,
} from '@blueprintjs/core'
import { useVirtualizer } from '@tanstack/react-virtual'
import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import styled, { css } from 'styled-components'
import { Popover } from 'views/components/etc/overlay'

import { sortedShipsSelector } from '../selectors'
import {
  SHIP_CATEGORIES,
  SHIP_CATEGORY_MAP,
  type ShipCategoryId,
} from '../types'
import {
  buildShipSearchIndex,
  createIndexedShipMatcher,
  type IndexedShipEntry,
} from '../utils'
import { controlSurface, scrollbarStyle, withAlpha } from './styles'

const ROW_HEIGHT = 34

const CATEGORY_OPTIONS: ReadonlyArray<{ id: ShipCategoryId; label: string }> = [
  { id: 'all', label: 'All' },
  ...SHIP_CATEGORIES.map((cat) => ({ id: cat.name, label: cat.name })),
]

const Panel = styled.div`
  width: min(460px, 92vw);
  max-height: min(440px, calc(100vh - 16px));
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  box-sizing: border-box;
  overflow: hidden;
  font-size: 13px;
  container-type: inline-size;
  background: ${(props) =>
    props.theme.variant === 'light'
      ? props.theme.LIGHT_GRAY5
      : props.theme.DARK_GRAY3};
  color: ${(props) =>
    props.theme.variant === 'light'
      ? props.theme.DARK_GRAY1
      : props.theme.LIGHT_GRAY5};
`

const SearchRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
`

const SearchInput = styled(InputGroup)`
  flex: 1;
  min-width: 0;
`

const Body = styled.div`
  display: grid;
  grid-template-columns: 136px minmax(0, 1fr);
  gap: 8px;
  flex: 1 1 auto;
  min-height: 0;
  height: min(340px, 58vh);
  overflow: hidden;

  @container (max-width: 400px) {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
`

const SidebarColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
  border-inline-end: 1px solid
    ${(props) =>
      props.theme.variant === 'light'
        ? props.theme.LIGHT_GRAY1
        : withAlpha(props.theme.GRAY1, 0.4)};
  padding-inline-end: 4px;

  @container (max-width: 400px) {
    flex-direction: row;
    align-items: center;
    border-inline-end: none;
    border-bottom: 1px solid
      ${(props) =>
        props.theme.variant === 'light'
          ? props.theme.LIGHT_GRAY1
          : withAlpha(props.theme.GRAY1, 0.4)};
    padding-inline-end: 0;
    padding-bottom: 6px;
  }
`

const CategoryRail = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  ${scrollbarStyle}

  @container (max-width: 400px) {
    flex-direction: row;
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
  }
`

const CategoryButton = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 5px 8px;
  border: 1px solid transparent;
  border-radius: 4px;
  font-size: 12px;
  font-weight: ${(props) => (props.$active ? 600 : 400)};
  line-height: 1.3;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.12s ease, border-color 0.12s ease;

  ${(props) => {
    const light = props.theme.variant === 'light'
    if (props.$active) {
      return css`
        background-color: ${withAlpha(props.theme.BLUE3, light ? 0.14 : 0.34)};
        border-color: ${props.theme.BLUE3};
        color: ${light ? props.theme.DARK_GRAY1 : '#ffffff'};
      `
    }
    return css`
      background-color: transparent;
      color: ${light ? props.theme.GRAY1 : props.theme.GRAY4};

      &:hover {
        ${controlSurface('hover', light ? props.theme.LIGHT_GRAY4 : props.theme.DARK_GRAY2)}
        color: ${light ? props.theme.DARK_GRAY1 : props.theme.LIGHT_GRAY5};
      }
    `
  }}

  &:focus-visible {
    outline: 2px solid ${(props) => props.theme.BLUE5};
    outline-offset: -2px;
  }

  @container (max-width: 400px) {
    width: auto;
  }
`

const CategorySpacer = styled.div`
  flex: 1;
  min-height: 4px;

  @container (max-width: 400px) {
    display: none;
  }
`

const ResetButton = styled(Button)`
  && {
    justify-content: flex-start;
    font-size: 12px;
    white-space: nowrap;
    flex-shrink: 0;
  }
`

const ListViewport = styled.div`
  position: relative;
  min-height: 0;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  ${scrollbarStyle}
`

const VirtualList = styled.div`
  position: relative;
  width: 100%;
`

const ShipRowButton = styled.button<{ $selected: boolean }>`
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: ${ROW_HEIGHT}px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  box-sizing: border-box;
  border: none;
  border-radius: 3px;
  background-color: ${(props) =>
    props.$selected
      ? withAlpha(
          props.theme.BLUE3,
          props.theme.variant === 'light' ? 0.16 : 0.34,
        )
      : 'transparent'};
  color: ${(props) =>
    props.theme.variant === 'light'
      ? props.theme.DARK_GRAY1
      : props.theme.LIGHT_GRAY5};
  font-size: 13px;
  text-align: left;
  cursor: pointer;

  &:hover {
    background-color: ${(props) =>
      props.$selected
        ? withAlpha(
            props.theme.BLUE3,
            props.theme.variant === 'light' ? 0.22 : 0.42,
          )
        : withAlpha(
            props.theme.BLUE5,
            props.theme.variant === 'light' ? 0.1 : 0.16,
          )};
  }

  &:focus-visible {
    outline: 2px solid ${(props) => props.theme.BLUE5};
    outline-offset: -2px;
  }
`

const ShipSortNo = styled.span`
  width: 36px;
  flex-shrink: 0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: ${(props) =>
    props.theme.variant === 'light' ? props.theme.GRAY1 : props.theme.GRAY4};
`

const ShipNameText = styled.span`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const HourlyTag = styled(Tag)`
  && {
    flex-shrink: 0;
    min-height: 18px;
    padding: 0 4px;
  }
`

const EmptyWrap = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 16px;
  box-sizing: border-box;
`

interface ShipPickerMenuProps {
  selectedShipId: number
  isPinned: boolean
  onSelect: (shipId: number) => void
  onClose: () => void
}

const ShipPickerMenu: React.FC<ShipPickerMenuProps> = ({
  selectedShipId,
  isPinned,
  onSelect,
  onClose,
}) => {
  const { t } = useTranslation('poi-plugin-secretary')
  const { t: tRes, i18n } = useTranslation('resources')
  const ships = useSelector(sortedShipsSelector)

  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [category, setCategory] = useState<ShipCategoryId>('all')
  const [activeIndex, setActiveIndex] = useState(0)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const pendingFocusIndexRef = useRef<number | null>(null)

  const searchIndex = useMemo<IndexedShipEntry[]>(
    () =>
      buildShipSearchIndex(ships, (apiName) =>
        tRes(apiName, { keySeparator: 'chiba' }),
      ),
    // Rebuild only when the ship roster or active language changes.
    [ships, tRes, i18n.language],
  )

  const matcher = useMemo(
    () => createIndexedShipMatcher(deferredQuery),
    [deferredQuery],
  )

  const filteredEntries = useMemo(() => {
    const allowedTypes = category === 'all' ? null : SHIP_CATEGORY_MAP[category]
    const trimmed = deferredQuery.trim()

    if (!trimmed) {
      if (!allowedTypes) return searchIndex
      return searchIndex.filter(
        (entry) =>
          typeof entry.ship.api_stype === 'number' &&
          allowedTypes.includes(entry.ship.api_stype),
      )
    }

    const scored: Array<{ entry: IndexedShipEntry; score: number; index: number }> = []
    for (let i = 0; i < searchIndex.length; i += 1) {
      const entry = searchIndex[i]
      if (
        allowedTypes &&
        (typeof entry.ship.api_stype !== 'number' ||
          !allowedTypes.includes(entry.ship.api_stype))
      ) {
        continue
      }
      const score = matcher(entry)
      if (score > 0) {
        scored.push({ entry, score, index: i })
      }
    }

    scored.sort((a, b) => b.score - a.score || a.index - b.index)
    return scored.map((item) => item.entry)
  }, [searchIndex, category, deferredQuery, matcher])

  const getItemKey = useCallback(
    (index: number) => filteredEntries[index]?.ship.api_id ?? index,
    [filteredEntries],
  )

  const virtualizer = useVirtualizer({
    count: filteredEntries.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
    initialRect: { width: 300, height: 340 },
    getItemKey,
  })

  useLayoutEffect(() => {
    pendingFocusIndexRef.current = null
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0
    }
    virtualizer.scrollToOffset(0)
    setActiveIndex(0)
  }, [category, deferredQuery, virtualizer])

  const focusOptionAtIndex = useCallback(
    (index: number) => {
      if (filteredEntries.length === 0) return
      const clamped = Math.max(0, Math.min(filteredEntries.length - 1, index))
      setActiveIndex(clamped)
      const mounted = scrollRef.current?.querySelector<HTMLButtonElement>(
        `button[data-index="${clamped}"]`,
      )
      if (mounted) {
        pendingFocusIndexRef.current = null
        mounted.focus()
        return
      }
      pendingFocusIndexRef.current = clamped
      virtualizer.scrollToIndex(clamped, { align: 'auto' })
    },
    [filteredEntries.length, virtualizer],
  )

  const virtualItems = virtualizer.getVirtualItems()

  useEffect(() => {
    const target = pendingFocusIndexRef.current
    if (target === null) return
    const el = scrollRef.current?.querySelector<HTMLButtonElement>(
      `button[data-index="${target}"]`,
    )
    if (el) {
      pendingFocusIndexRef.current = null
      el.focus()
    }
  }, [virtualItems])

  const handleSelectShip = useCallback(
    (shipId: number) => {
      onSelect(shipId)
      onClose()
    },
    [onSelect, onClose],
  )

  const handleUseCurrent = useCallback(() => {
    onSelect(0)
    onClose()
  }, [onSelect, onClose])

  const handleClear = useCallback(() => {
    setQuery('')
  }, [])

  const handleSearchKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'ArrowDown' && filteredEntries.length > 0) {
        e.preventDefault()
        focusOptionAtIndex(0)
      }
    },
    [filteredEntries.length, focusOptionAtIndex],
  )

  const handleCategoryKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
      let nextIndex = -1
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        nextIndex = (currentIndex + 1) % CATEGORY_OPTIONS.length
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        nextIndex =
          (currentIndex - 1 + CATEGORY_OPTIONS.length) % CATEGORY_OPTIONS.length
      } else if (e.key === 'Home') {
        nextIndex = 0
      } else if (e.key === 'End') {
        nextIndex = CATEGORY_OPTIONS.length - 1
      }
      if (nextIndex >= 0) {
        e.preventDefault()
        setCategory(CATEGORY_OPTIONS[nextIndex].id)
        tabRefs.current[nextIndex]?.focus()
      }
    },
    [],
  )

  const handleOptionKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        focusOptionAtIndex(index + 1)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        focusOptionAtIndex(index - 1)
      } else if (e.key === 'Home') {
        e.preventDefault()
        focusOptionAtIndex(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        focusOptionAtIndex(filteredEntries.length - 1)
      }
    },
    [filteredEntries.length, focusOptionAtIndex],
  )

  const safeActiveIndex =
    filteredEntries.length === 0
      ? 0
      : Math.min(activeIndex, filteredEntries.length - 1)
  const isActiveMounted = virtualItems.some(
    (item) => item.index === safeActiveIndex,
  )

  return (
    <Panel data-ship-picker-panel="">
      <SearchRow>
        <SearchInput
          leftIcon="search"
          value={query}
          placeholder={t('Search')}
          aria-label={t('Search')}
          onChange={(e) => setQuery(e.currentTarget.value)}
          onKeyDown={handleSearchKeyDown}
          rightElement={
            query ? (
              <Button
                minimal
                icon="cross"
                aria-label={t('Clear')}
                onClick={handleClear}
              />
            ) : undefined
          }
        />
      </SearchRow>

      <Body>
        <SidebarColumn>
          <CategoryRail role="tablist" aria-label={t('Ship type')}>
            {CATEGORY_OPTIONS.map((opt, idx) => {
              const active = category === opt.id
              return (
                <CategoryButton
                  key={opt.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el
                  }}
                  type="button"
                  role="tab"
                  tabIndex={active ? 0 : -1}
                  aria-selected={active}
                  $active={active}
                  data-category={opt.id}
                  onClick={() => setCategory(opt.id)}
                  onKeyDown={(e) => handleCategoryKeyDown(e, idx)}
                >
                  {t(opt.label)}
                </CategoryButton>
              )
            })}
            <CategorySpacer />
          </CategoryRail>
          <ResetButton
            minimal
            small
            icon="reset"
            intent={isPinned ? Intent.PRIMARY : Intent.NONE}
            onClick={handleUseCurrent}
          >
            {t('Current secretary')}
          </ResetButton>
        </SidebarColumn>

        <ListViewport
          ref={scrollRef}
          data-ship-list-scroll=""
          onWheel={() => {
            pendingFocusIndexRef.current = null
          }}
          onPointerDown={() => {
            pendingFocusIndexRef.current = null
          }}
        >
          {filteredEntries.length === 0 ? (
            <EmptyWrap>
              <NonIdealState
                icon="search"
                title={t('No matching ships')}
                action={
                  query ? (
                    <Button small onClick={handleClear}>
                      {t('Clear')}
                    </Button>
                  ) : undefined
                }
              />
            </EmptyWrap>
          ) : (
            <VirtualList
              role="listbox"
              aria-label={t('Select secretary')}
              style={{ height: virtualizer.getTotalSize() }}
            >
              {virtualItems.map((virtualRow, rowPos) => {
                const entry = filteredEntries[virtualRow.index]
                const { ship, localizedName, sortPadded } = entry
                const selected = ship.api_id === selectedShipId
                const isTabStop =
                  virtualRow.index === safeActiveIndex ||
                  (!isActiveMounted && rowPos === 0)
                return (
                  <ShipRowButton
                    key={ship.api_id}
                    type="button"
                    role="option"
                    tabIndex={isTabStop ? 0 : -1}
                    aria-selected={selected}
                    $selected={selected}
                    data-ship-id={ship.api_id}
                    data-index={virtualRow.index}
                    style={{
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                    onFocus={() => setActiveIndex(virtualRow.index)}
                    onKeyDown={(e) => handleOptionKeyDown(e, virtualRow.index)}
                    onClick={() => handleSelectShip(ship.api_id)}
                  >
                    <ShipSortNo>{sortPadded || '0000'}</ShipSortNo>
                    <ShipNameText>{localizedName}</ShipNameText>
                    {ship.hasHourlyVoice && (
                      <HourlyTag
                        minimal
                        round
                        intent={Intent.PRIMARY}
                        title={t('Hourly Voice')}
                        aria-label={t('Hourly Voice')}
                      >
                        <Icon icon="time" size={11} />
                      </HourlyTag>
                    )}
                  </ShipRowButton>
                )
              })}
            </VirtualList>
          )}
        </ListViewport>
      </Body>
    </Panel>
  )
}

export interface ShipDropdownProps {
  selectedShipId: number
  isPinned: boolean
  onSelect: (shipId: number) => void
}

export const ShipDropdown: React.FC<ShipDropdownProps> = ({
  selectedShipId,
  isPinned,
  onSelect,
}) => {
  const { t } = useTranslation('poi-plugin-secretary')
  const [isOpen, setIsOpen] = useState(false)

  const handleClose = useCallback(() => {
    setIsOpen(false)
  }, [])

  return (
    <Popover
      isOpen={isOpen}
      onInteraction={setIsOpen}
      hasBackdrop
      placement="bottom-start"
      modifiers={{
        preventOverflow: {
          enabled: true,
          options: { altAxis: true, tether: true, padding: 8 },
        },
      }}
      content={
        isOpen ? (
          <ShipPickerMenu
            selectedShipId={selectedShipId}
            isPinned={isPinned}
            onSelect={onSelect}
            onClose={handleClose}
          />
        ) : (
          // Keep Popover enabled with non-empty placeholder while closed so
          // Blueprint never disables the trigger or emits a console warning,
          // and ShipPickerMenu (selector + search index) mounts lazily on open.
          <span />
        )
      }
    >
      <Button
        minimal
        icon="list"
        aria-label={t('Select secretary')}
        title={t('Select secretary')}
        active={isOpen}
      />
    </Popover>
  )
}

export default ShipDropdown
