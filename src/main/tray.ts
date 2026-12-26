import { Menu, Tray, nativeImage } from 'electron'
import type { Reminder } from '../shared/types'

export interface TrayControllerOptions {
  isMac: boolean
  iconPath: string
  templateIconPath: string
  onOpen: () => void
  onQuit: () => void
  logger?: { warn(message: string): void }
}

export function trayTooltipFor(reminders: readonly Reminder[]): string {
  if (reminders.some((r) => r.status === 'ringing')) return 'DayCue · 到时间了'
  if (reminders.length > 0) return `DayCue · ${reminders.length} 个提醒`
  return 'DayCue'
}

/** Windows notification-area icon / macOS menu bar status item. */
export class TrayController {
  private readonly opts: TrayControllerOptions
  private tray: Tray | null = null

  constructor(options: TrayControllerOptions) {
    this.opts = options
  }

  create(): void {
    if (this.tray) return
    try {
      const image = this.opts.isMac
        ? nativeImage.createFromPath(this.opts.templateIconPath)
        : nativeImage.createFromPath(this.opts.iconPath)
      if (this.opts.isMac) image.setTemplateImage(true)
      const tray = new Tray(image)
      this.tray = tray

      const menu = Menu.buildFromTemplate([
        { label: '打开 DayCue', click: () => this.opts.onOpen() },
        { type: 'separator' },
        { label: '退出 DayCue', click: () => this.opts.onQuit() }
      ])

      if (this.opts.isMac) {
        // macOS: left click opens the app, right click shows the menu.
        tray.on('click', () => this.opts.onOpen())
        tray.on('right-click', () => tray.popUpContextMenu(menu))
      } else {
        tray.setContextMenu(menu)
        tray.on('click', () => this.opts.onOpen())
      }
      tray.setToolTip('DayCue')
    } catch {
      this.opts.logger?.warn('[tray] Unable to create tray/menu-bar icon; app still runs.')
      this.tray = null
    }
  }

  updateTooltip(reminders: readonly Reminder[]): void {
    if (!this.tray) return
    try {
      this.tray.setToolTip(trayTooltipFor(reminders))
    } catch {
      // ignore
    }
  }

  destroy(): void {
    if (!this.tray) return
    try {
      this.tray.destroy()
    } catch {
      // ignore
    }
    this.tray = null
  }
}
