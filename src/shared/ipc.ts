import type {
  ActionResponse,
  AppInfo,
  CreateReminderResult,
  ReminderSnapshot,
  VoiceEvent,
  VoiceStartResult
} from './types'

export const IPC = {
  remindersGet: 'reminders:get',
  remindersCreate: 'reminders:create',
  remindersCancel: 'reminders:cancel',
  remindersComplete: 'reminders:complete',
  remindersSnooze: 'reminders:snooze',
  remindersChanged: 'reminders:changed',
  voiceStart: 'voice:start',
  voiceStop: 'voice:stop',
  voiceEvent: 'voice:event',
  windowMinimize: 'window:minimize',
  windowHide: 'window:hide',
  windowTogglePin: 'window:toggle-pin',
  appInfo: 'app:info'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]

// Compile-time guard that the API shape stays aligned with the contract.
export type ReminderApi = {
  getSnapshot(): Promise<ReminderSnapshot>
  create(text: string, defaultDurationMs?: number): Promise<CreateReminderResult>
  cancel(id: string): Promise<ActionResponse>
  complete(id: string): Promise<ActionResponse>
  snooze(id: string): Promise<ActionResponse>
  onChanged(listener: (snapshot: ReminderSnapshot) => void): () => void
}

export type VoiceApi = {
  start(): Promise<VoiceStartResult>
  stop(): Promise<{ ok: true }>
  onEvent(listener: (event: VoiceEvent) => void): () => void
}

export type AppApi = {
  getInfo(): Promise<AppInfo>
}
