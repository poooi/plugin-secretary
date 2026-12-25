import { Button, Checkbox, Icon, Intent, Tag } from '@blueprintjs/core'
import React, { memo, useCallback, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector, useStore } from 'react-redux'
import styled, { css } from 'styled-components'
import type { IState } from 'views/utils/selectors'

import {
  activeRemodelChainSelector,
  activeSecretaryShipIdSelector,
  activeSecretarySummarySelector,
  enableHourlyVoiceSelector,
  notifySecretaryIdSelector,
  serverIpSelector,
} from '../selectors'
import type { NotificationVoiceType, VoiceConfigKey } from '../types'
import {
  buildVoiceUrl,
  NOTIFICATION_VOICE_CONFIG,
  resolveServer,
  triggerHourlyNotify,
  voiceSyncManager,
} from '../voice'
import { ShipDropdown } from './ship-dropdown'
import { controlSurface, scrollbarStyle, withAlpha } from './styles'

const VOICE_TYPE_CONFIG_KEY: Readonly<Record<NotificationVoiceType, VoiceConfigKey>> = {
  construction: 'poi.notify.construction.audio',
  repair: 'poi.notify.repair.audio',
  expedition: 'poi.notify.expedition.audio',
  morale: 'poi.notify.morale.audio',
}

const Root = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  width: 100%;
  padding: 12px;
  box-sizing: border-box;
  overflow-y: auto;
  overflow-x: hidden;
  font-size: 14px;
  line-height: 1.4;
  background-color: var(
    --poi-background-color,
    ${(props) =>
      props.theme.variant === 'light'
        ? props.theme.LIGHT_GRAY5
        : props.theme.DARK_GRAY2}
  );
  color: ${(props) =>
    props.theme.variant === 'light'
      ? props.theme.DARK_GRAY1
      : props.theme.LIGHT_GRAY5};
  ${scrollbarStyle}
`

const Card = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 6px;
  border: 1px solid
    ${(props) =>
      props.theme.variant === 'light'
        ? props.theme.LIGHT_GRAY1
        : withAlpha(props.theme.GRAY1, 0.35)};
  ${(props) =>
    controlSurface(
      'rest',
      props.theme.variant === 'light'
        ? '#ffffff'
        : withAlpha(props.theme.DARK_GRAY3, 0.72),
    )}
`

const HeaderRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
`

const ShipTitleGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  flex-wrap: wrap;
`

const ShipName = styled.h2`
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const ModeTag = styled(Tag)`
  && {
    flex-shrink: 0;
  }
`

const RemodelRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`

const RemodelChip = styled.button<{ $selected: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 4px;
  border: 1px solid;
  font-size: 12px;
  line-height: 1.3;
  cursor: pointer;
  max-width: 100%;
  transition: background-color 0.12s ease, border-color 0.12s ease;

  ${(props) => {
    const light = props.theme.variant === 'light'
    if (props.$selected) {
      return css`
        background-color: ${withAlpha(props.theme.BLUE3, light ? 0.14 : 0.36)};
        border-color: ${props.theme.BLUE3};
        color: ${light ? props.theme.DARK_GRAY1 : '#ffffff'};
        font-weight: 600;
      `
    }
    return css`
      ${controlSurface('rest', light ? props.theme.LIGHT_GRAY4 : props.theme.DARK_GRAY2)}
      border-color: ${light ? props.theme.LIGHT_GRAY1 : withAlpha(props.theme.GRAY1, 0.55)};
      color: ${light ? props.theme.GRAY1 : props.theme.GRAY4};

      &:hover {
        border-color: ${props.theme.BLUE5};
        color: ${light ? props.theme.DARK_GRAY1 : props.theme.LIGHT_GRAY5};
      }
    `
  }}

  &:focus-visible {
    outline: 2px solid ${(props) => props.theme.BLUE5};
    outline-offset: 1px;
  }
`

const RemodelChipLabel = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const HourlyCheckbox = styled(Checkbox)`
  && {
    margin: 0;
    font-size: 13px;
  }
`

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`

const SectionTitle = styled.h3`
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: ${(props) =>
    props.theme.variant === 'light' ? props.theme.GRAY1 : props.theme.GRAY4};
`

const SectionRule = styled.hr`
  flex: 1;
  margin: 0;
  border: none;
  border-top: 1px solid
    ${(props) =>
      props.theme.variant === 'light'
        ? props.theme.LIGHT_GRAY1
        : withAlpha(props.theme.GRAY1, 0.35)};
`

const TestGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 8px;
`

const HourlyHint = styled.p`
  margin: 0;
  font-size: 12px;
  color: ${(props) =>
    props.theme.variant === 'light' ? props.theme.GRAY1 : props.theme.GRAY4};
`

const VOICE_TESTS: ReadonlyArray<{ type: NotificationVoiceType; label: string }> = [
  { type: 'construction', label: 'Construction' },
  { type: 'repair', label: 'Docking' },
  { type: 'expedition', label: 'Expedition' },
  { type: 'morale', label: 'Morale' },
]

export const SecretaryApp: React.FC = memo(() => {
  const { t } = useTranslation('poi-plugin-secretary')
  const { t: tRes } = useTranslation('resources')
  const store = useStore<IState>()

  const notifySecretary = useSelector(notifySecretaryIdSelector)
  const activeShipId = useSelector(activeSecretaryShipIdSelector)
  const ship = useSelector(activeSecretarySummarySelector)
  const remodelChain = useSelector(activeRemodelChainSelector)
  const enableHourlyVoice = useSelector(enableHourlyVoiceSelector)
  const serverIp = useSelector(serverIpSelector)

  const activeShipFilename = ship?.api_filename ?? ''
  const hasHourly = Boolean(ship?.hasHourlyVoice)
  const isPinned = notifySecretary > 0

  useEffect(() => {
    void voiceSyncManager.sync(activeShipId, store.getState())
  }, [activeShipId, activeShipFilename, serverIp, store])

  const handleSelectShip = useCallback((id: number) => {
    window.config.set('plugin.secretary.ship', id)
  }, [])

  const handleResetToCurrent = useCallback(() => {
    window.config.set('plugin.secretary.ship', 0)
  }, [])

  const handleToggleHourlyVoice = useCallback(() => {
    window.config.set(
      'plugin.secretary.hourly_voice_enable',
      !enableHourlyVoice,
    )
  }, [enableHourlyVoice])

  // Always pass an explicit audio URL for the currently displayed ship so
  // auditioning never falls back to a previous ship's cached config value.
  const canAudition = Boolean(ship?.api_filename)

  const handleAudition = useCallback(
    (type: NotificationVoiceType) => {
      if (!ship?.api_filename) return
      const voiceId = NOTIFICATION_VOICE_CONFIG[VOICE_TYPE_CONFIG_KEY[type]]
      const server = resolveServer(store.getState())
      const audio = buildVoiceUrl(
        server,
        ship.api_filename,
        ship.api_id,
        voiceId,
      )
      if (!audio) return
      window.notify?.(null, { type, audio })
    },
    [ship, store],
  )

  const handleHourlyVoiceTest = useCallback(() => {
    triggerHourlyNotify({
      force: true,
      state: store.getState(),
    })
  }, [store])

  const shipTitle = ship
    ? tRes(ship.api_name, { keySeparator: 'chiba' })
    : t('Not logged in')

  return (
    <Root id="secretary" className="secretary">
      <Card>
        <HeaderRow>
          <ShipDropdown
            selectedShipId={activeShipId}
            isPinned={isPinned}
            onSelect={handleSelectShip}
          />
          <ShipTitleGroup>
            <ShipName>{shipTitle}</ShipName>
            {!isPinned && ship && (
              <ModeTag minimal>{t('Current secretary')}</ModeTag>
            )}
            {isPinned && (
              <Button
                minimal
                small
                icon="reset"
                onClick={handleResetToCurrent}
              >
                {t('Follow flagship')}
              </Button>
            )}
            {hasHourly && (
              <ModeTag minimal round intent={Intent.PRIMARY} icon="time">
                {t('Hourly Voice')}
              </ModeTag>
            )}
          </ShipTitleGroup>
        </HeaderRow>

        {remodelChain.length > 1 && (
          <RemodelRow role="group" aria-label={t('Remodel chain')}>
            {remodelChain.map((member) => {
              const selected = member.api_id === ship?.api_id
              return (
                <RemodelChip
                  key={member.api_id}
                  type="button"
                  aria-pressed={selected}
                  $selected={selected}
                  data-remodel-ship-id={member.api_id}
                  onClick={() => handleSelectShip(member.api_id)}
                >
                  <RemodelChipLabel>
                    {tRes(member.api_name, { keySeparator: 'chiba' })}
                  </RemodelChipLabel>
                  {member.hasHourlyVoice && <Icon icon="time" size={11} />}
                </RemodelChip>
              )
            })}
          </RemodelRow>
        )}

        <HourlyCheckbox
          checked={enableHourlyVoice}
          onChange={handleToggleHourlyVoice}
          label={t("Play secretary's hourly voice when volume off")}
        />
      </Card>

      <Card>
        <SectionHeader>
          <SectionTitle>{t('Test')}</SectionTitle>
          <SectionRule />
        </SectionHeader>

        <TestGrid id="voice-test">
          {VOICE_TESTS.map(({ type, label }) => (
            <Button
              key={type}
              intent={Intent.SUCCESS}
              disabled={!canAudition}
              onClick={() => handleAudition(type)}
            >
              {t(label)}
            </Button>
          ))}
        </TestGrid>

        <Button
          fill
          icon="time"
          intent={canAudition && hasHourly ? Intent.SUCCESS : Intent.NONE}
          disabled={!canAudition || !hasHourly}
          onClick={handleHourlyVoiceTest}
        >
          {t('Hourly Voice')}
        </Button>

        {ship && !hasHourly && (
          <HourlyHint>{t('Hourly voice is not available for this ship')}</HourlyHint>
        )}
      </Card>
    </Root>
  )
})

SecretaryApp.displayName = 'SecretaryApp'

export const reactClass = SecretaryApp

export default SecretaryApp
