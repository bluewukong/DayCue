import { Notification, app, ipcMain, powerMonitor } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { IPC } from '../shared/ipc'
import type { ActionResponse, AppInfo, CreateReminderResult, Reminder } from '../shared/types'
import { Notifier, type NotificationLike } from './notifier'
import {
  getE2EUserDataOverride,
  isChimeDisabled,
  isE2E,
  isMac,
  isNativeNotifyDisabled,
  isTrayDisabled,
  isWindows,
  mapPlatform
} from './platform'
import { ACTION_MESSAGES, ReminderService, STORE_ERROR_MESSAGE } from './reminder-service'
import { resourcePath } from './resources'
import { ReminderStore, STORE_FILENAME } from './store'
import { TrayController } from './tray'
import { VoiceBridge } from './voice-bridge'
import { WindowManager } from './window'

// Before app ready: autoplay + Windows notification identity + E2E test data dir.
// DayCue is a lightweight 4Hz UI: software rendering keeps driver/GPU memory low
// on VMs and remote desktops without a perceptible experience cost.
app.disableHardwareAcceleration()
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
if (isWindows()) app.setAppUserModelId('com.daycue.app')

const e2eUserData = getE2EUserDataOverride()
if (e2eUserData) {
  try {
    fs.mkdirSync(e2eUserData, { recursive: true })
    app.setPath('userData', e2eUserData)
  } catch {
    // fall back to the default userData path
  }
}

const logger = { warn: (message: string): void => console.warn(message) }

let windows: WindowManager
let service: ReminderService
let voiceBridge: VoiceBridge
let tray: TrayController | null = null
let notifier: Notifier

function invalidRequest(): { ok: false; error: { code: 'invalid_request'; message: string } } {
  return { ok: false, error: { code: 'invalid_request', message: ACTION_MESSAGES.invalid_request } }
}

function isValidId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 64
}

function broadcastReminders(snapshot: ReturnType<ReminderService['getSnapshot']>): void {
  const win = windows?.getWindow()
  if (win && !win.isDestroyed()) {
    win.webContents.send(IPC.remindersChanged, snapshot)
  }
  tray?.updateTooltip(snapshot.reminders)
}

function handleDue(reminder: Reminder): void {
  notifier.notify(reminder)
  notifier.focusWindow()
  try {
    tray?.updateTooltip(service.getSnapshot().reminders)
  } catch {
    // ignore
  }
}

function registerIpc(): void {
  ipcMain.handle(IPC.remindersGet, () => service.getSnapshot())

  ipcMain.handle(
    IPC.remindersCreate,
    (_event, text: unknown, defaultDurationMs: unknown): CreateReminderResult => {
      if (typeof text !== 'string') return invalidRequest()
      if (defaultDurationMs !== undefined) {
        if (typeof defaultDurationMs !== 'number' || !Number.isFinite(defaultDurationMs)) {
          return invalidRequest()
        }
      }
      return service.create(text, defaultDurationMs)
    }
  )

  const handleAction = (
    channel: string,
    action: (id: string) => ActionResponse
  ): void => {
    ipcMain.handle(channel, (_event, id: unknown): ActionResponse => {
      if (!isValidId(id)) return invalidRequest()
      try {
        return action(id)
      } catch {
        return { ok: false, error: { code: 'store_error', message: STORE_ERROR_MESSAGE } }
      }
    })
  }
  handleAction(IPC.remindersCancel, (id) => service.cancel(id))
  handleAction(IPC.remindersComplete, (id) => service.complete(id))
  handleAction(IPC.remindersSnooze, (id) => service.snooze(id))

  ipcMain.on(IPC.windowMinimize, () => {
    windows.minimizeMainWindow()
  })
  ipcMain.on(IPC.windowHide, () => {
    windows.hideMainWindow()
  })
  ipcMain.handle(IPC.windowTogglePin, () => windows.togglePin())

  ipcMain.handle(IPC.appInfo, (): AppInfo => ({
    platform: mapPlatform(),
    version: app.getVersion(),
    voiceMode: voiceBridge.getMode(),
    isPackaged: app.isPackaged,
    isE2E: isE2E(),
    chimeEnabled: !isChimeDisabled(),
    frame: isMac() ? 'mac' : 'custom'
  }))

  ipcMain.handle(IPC.voiceStart, () => voiceBridge.start())
  ipcMain.handle(IPC.voiceStop, () => voiceBridge.stop())
}

function createNotifier(): Notifier {
  return new Notifier({
    isSupported: () => Notification.isSupported(),
    create: ({ title, body }) => new Notification({ title, body }) as unknown as NotificationLike,
    isDisabled: isNativeNotifyDisabled,
    showMainWindow: () => windows.showMainWindow(),
    flashFrame: () => windows.flashFrame(),
    dockBounce: () => {
      if (isMac()) {
        try {
          app.dock?.bounce('critical')
        } catch {
          // ignore
        }
      }
    },
    logger
  })
}

function bootstrap(): void {
  const rendererUrl = !app.isPackaged ? process.env['ELECTRON_RENDERER_URL'] : undefined
  const isDev = !app.isPackaged && typeof rendererUrl === 'string' && rendererUrl.length > 0
  const preloadPath = path.join(__dirname, '../preload/index.js')
  const rendererFile = path.join(__dirname, '../renderer/index.html')

  windows = new WindowManager({
    isMac: isMac(),
    isDev,
    rendererUrl,
    preloadPath,
    rendererFile
  })
  notifier = createNotifier()

  if (!isTrayDisabled()) {
    tray = new TrayController({
      isMac: isMac(),
      iconPath: resourcePath('tray.png'),
      templateIconPath: resourcePath('trayTemplate.png'),
      onOpen: () => windows.showMainWindow(),
      onQuit: () => app.quit(),
      logger
    })
    tray.create()
  }

  const store = new ReminderStore(path.join(app.getPath('userData'), STORE_FILENAME), { logger })
  service = new ReminderService({
    store,
    logger,
    onDue: handleDue,
    onChange: broadcastReminders
  })
  service.init()

  voiceBridge = new VoiceBridge({
    emit: (event) => {
      const win = windows.getWindow()
      if (win && !win.isDestroyed()) win.webContents.send(IPC.voiceEvent, event)
    },
    platform: process.platform,
    windowsScriptPath: resourcePath('voice', 'windows-dictation.ps1'),
    macBinaryPath: resourcePath('voice', 'daycue-dictation-macos'),
    logger
  })

  registerIpc()

  const win = windows.createWindow()
  win.once('ready-to-show', () => {
    service.flushStartupRinging()
    try {
      tray?.updateTooltip(service.getSnapshot().reminders)
    } catch {
      // ignore
    }
  })

  powerMonitor.on('resume', () => service.tick())
  powerMonitor.on('unlock-screen', () => service.tick())

  app.on('second-instance', () => {
    windows.showMainWindow()
  })
  app.on('activate', () => {
    windows.showMainWindow()
  })
  app.on('window-all-closed', () => {
    // Keep running in the tray/menu bar; quitting happens only via the tray menu or Cmd+Q.
  })
  app.on('before-quit', () => {
    windows.prepareQuit()
    try {
      voiceBridge.dispose()
    } catch {
      // ignore
    }
    try {
      service.dispose()
    } catch {
      // ignore
    }
    tray?.destroy()
    tray = null
  })
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()
if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.whenReady().then(() => {
    bootstrap()
  })
}
