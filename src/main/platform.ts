import {
  SNOOZE_MS,
  SNOOZE_MS_MAX_E2E,
  SNOOZE_MS_MIN_E2E
} from '../shared/constants'
import type { AppPlatform } from '../shared/types'

export function isWindows(): boolean {
  return process.platform === 'win32'
}

export function isMac(): boolean {
  return process.platform === 'darwin'
}

export function isE2E(): boolean {
  return process.env['DAYCUE_E2E'] === '1'
}

export function mapPlatform(platform: NodeJS.Platform = process.platform): AppPlatform {
  if (platform === 'win32') return 'win32'
  if (platform === 'darwin') return 'darwin'
  return 'other'
}

export function isNativeNotifyDisabled(): boolean {
  return process.env['DAYCUE_DISABLE_NATIVE_NOTIFY'] === '1'
}

export function isTrayDisabled(): boolean {
  return process.env['DAYCUE_DISABLE_TRAY'] === '1'
}

export function isChimeDisabled(): boolean {
  return process.env['DAYCUE_DISABLE_CHIME'] === '1'
}

/** Only honored when DAYCUE_E2E=1; production ignores any userData override. */
export function getE2EUserDataOverride(): string | null {
  if (!isE2E()) return null
  const raw = process.env['DAYCUE_USER_DATA']
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : null
}

/** Only honored when DAYCUE_E2E=1 and within the allowed 500–60000 integer range. */
export function getE2ESnoozeMsOverride(): number | null {
  if (!isE2E()) return null
  const raw = process.env['DAYCUE_E2E_SNOOZE_MS']
  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) return null
  const value = Number(raw.trim())
  if (!Number.isSafeInteger(value)) return null
  if (value < SNOOZE_MS_MIN_E2E || value > SNOOZE_MS_MAX_E2E) return null
  return value
}

export function getSnoozeMs(): number {
  return getE2ESnoozeMsOverride() ?? SNOOZE_MS
}

/** Voice fixture: only when DAYCUE_E2E=1. Empty string means disabled. */
export function getVoiceFixture(): string | null {
  if (!isE2E()) return null
  const raw = process.env['DAYCUE_VOICE_FIXTURE']
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function getVoiceFixtureAutoEndMs(): number {
  const DEFAULT = 80
  if (!isE2E()) return DEFAULT
  const raw = process.env['DAYCUE_VOICE_FIXTURE_AUTO_END_MS']
  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) return DEFAULT
  const value = Number(raw.trim())
  if (!Number.isSafeInteger(value) || value < 0 || value > 5000) return DEFAULT
  return value
}
