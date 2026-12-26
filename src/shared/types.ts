export type ReminderStatus = 'scheduled' | 'ringing'
export type TimeSource = 'explicit' | 'default'
export type TimeKind = 'duration' | 'clock' | 'default'

export interface Reminder {
  id: string
  title: string
  dueAt: number
  createdAt: number
  timerStartedAt: number
  status: ReminderStatus
  snoozeCount: number
  timeSource: TimeSource
}

export interface ReminderSnapshot {
  reminders: Reminder[]
  now: number
}

export type ParserErrorCode =
  | 'empty'
  | 'incomplete_time'
  | 'unsupported_time'
  | 'too_far'
  | 'past'
  | 'invalid_time'
  | 'input_too_long'
  | 'title_too_long'

export interface ParsedSchedule {
  dueAt: number
  title: string
  timeKind: TimeKind
  timeSource: TimeSource
  matchedText: string
}

export type ParseResult =
  | ({ ok: true } & ParsedSchedule)
  | { ok: false; code: ParserErrorCode; message: string }

export type CreateErrorCode = ParserErrorCode | 'store_error' | 'invalid_request'

export type CreateReminderResult =
  | { ok: true; reminder: Reminder; snapshot: ReminderSnapshot }
  | { ok: false; error: { code: CreateErrorCode; message: string } }

export type ActionErrorCode =
  | 'not_found'
  | 'already_ringing'
  | 'not_ringing'
  | 'store_error'
  | 'invalid_request'

export type ActionResponse =
  | { ok: true; snapshot: ReminderSnapshot; reminder?: Reminder }
  | { ok: false; error: { code: ActionErrorCode; message: string } }

export type VoiceErrorCode =
  | 'no-audio'
  | 'no-permission'
  | 'unavailable'
  | 'no-result'
  | 'network'
  | 'too-long'
  | 'unknown'

export type VoiceEvent =
  | { type: 'ready'; mode: 'windows' | 'macos' }
  | { type: 'hypothesis'; text: string }
  | { type: 'result'; text: string; confidence?: number }
  | { type: 'error'; code: VoiceErrorCode; message: string }
  | { type: 'end' }

export type VoiceStartResult =
  | { ok: true; mode: 'windows' | 'macos' }
  | { ok: false; error: { code: VoiceErrorCode; message: string } }

export type VoiceMode = 'windows' | 'macos' | 'none'

export type AppPlatform = 'win32' | 'darwin' | 'other'

export interface AppInfo {
  platform: AppPlatform
  version: string
  voiceMode: VoiceMode
  isPackaged: boolean
  isE2E: boolean
  chimeEnabled: boolean
  frame?: 'custom' | 'mac'
}

export interface ReminderStore {
  schemaVersion: number
  reminders: Reminder[]
}

export interface DayCueApi {
  readonly platform: AppPlatform
  reminders: {
    getSnapshot(): Promise<ReminderSnapshot>
    create(text: string, defaultDurationMs?: number): Promise<CreateReminderResult>
    cancel(id: string): Promise<ActionResponse>
    complete(id: string): Promise<ActionResponse>
    snooze(id: string): Promise<ActionResponse>
    onChanged(listener: (snapshot: ReminderSnapshot) => void): () => void
  }
  voice: {
    start(): Promise<VoiceStartResult>
    stop(): Promise<{ ok: true }>
    onEvent(listener: (event: VoiceEvent) => void): () => void
  }
  window: {
    minimize(): void
    hide(): void
    togglePin(): Promise<boolean>
  }
  app: {
    getInfo(): Promise<AppInfo>
  }
}
