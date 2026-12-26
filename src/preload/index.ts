import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type {
  ActionResponse,
  AppInfo,
  AppPlatform,
  CreateReminderResult,
  DayCueApi,
  ReminderSnapshot,
  VoiceEvent,
  VoiceStartResult
} from '../shared/types'

function mapPlatform(): AppPlatform {
  if (process.platform === 'win32') return 'win32'
  if (process.platform === 'darwin') return 'darwin'
  return 'other'
}

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_event: unknown, payload: T): void => {
    listener(payload)
  }
  ipcRenderer.on(channel, wrapped)
  return () => {
    ipcRenderer.removeListener(channel, wrapped)
  }
}

const api: DayCueApi = {
  platform: mapPlatform(),
  reminders: {
    getSnapshot: () => ipcRenderer.invoke(IPC.remindersGet) as Promise<ReminderSnapshot>,
    create: (text: string, defaultDurationMs?: number) =>
      ipcRenderer.invoke(IPC.remindersCreate, text, defaultDurationMs) as Promise<CreateReminderResult>,
    cancel: (id: string) => ipcRenderer.invoke(IPC.remindersCancel, id) as Promise<ActionResponse>,
    complete: (id: string) => ipcRenderer.invoke(IPC.remindersComplete, id) as Promise<ActionResponse>,
    snooze: (id: string) => ipcRenderer.invoke(IPC.remindersSnooze, id) as Promise<ActionResponse>,
    onChanged: (listener) => subscribe<ReminderSnapshot>(IPC.remindersChanged, listener)
  },
  voice: {
    start: () => ipcRenderer.invoke(IPC.voiceStart) as Promise<VoiceStartResult>,
    stop: () => ipcRenderer.invoke(IPC.voiceStop) as Promise<{ ok: true }>,
    onEvent: (listener) => subscribe<VoiceEvent>(IPC.voiceEvent, listener)
  },
  window: {
    minimize: () => {
      ipcRenderer.send(IPC.windowMinimize)
    },
    hide: () => {
      ipcRenderer.send(IPC.windowHide)
    },
    togglePin: () => ipcRenderer.invoke(IPC.windowTogglePin) as Promise<boolean>
  },
  app: {
    getInfo: () => ipcRenderer.invoke(IPC.appInfo) as Promise<AppInfo>
  }
}

contextBridge.exposeInMainWorld('daycue', api)
