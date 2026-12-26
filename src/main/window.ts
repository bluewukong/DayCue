import { app, BrowserWindow } from 'electron'

export interface WindowManagerOptions {
  isMac: boolean
  isDev: boolean
  rendererUrl?: string
  preloadPath: string
  rendererFile: string
}

const WINDOW_BACKGROUND = '#00000000'

/**
 * Owns the single main BrowserWindow and platform window behavior:
 * close hides (tray/menu bar), show/focus restores, pin toggles always-on-top.
 */
export class WindowManager {
  private readonly opts: WindowManagerOptions
  private win: BrowserWindow | null = null
  private quitting = false

  constructor(options: WindowManagerOptions) {
    this.opts = options
  }

  createWindow(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win

    const mac = this.opts.isMac
    const win = new BrowserWindow({
      width: 1120,
      height: 740,
      minWidth: 940,
      minHeight: 640,
      show: false,
      title: 'DayCue',
      backgroundColor: WINDOW_BACKGROUND,
      transparent: true,
      resizable: true,
      fullscreenable: false,
      ...(mac
        ? {
            titleBarStyle: 'hiddenInset' as const,
            trafficLightPosition: { x: 18, y: 22 }
          }
        : { frame: false }),
      webPreferences: {
        preload: this.opts.preloadPath,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        spellcheck: false,
        webSecurity: true
      }
    })

    win.setMenuBarVisibility(false)
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (event) => {
      event.preventDefault()
    })

    win.on('close', (event) => {
      if (!this.quitting) {
        event.preventDefault()
        win.hide()
      }
    })

    win.on('focus', () => {
      if (process.platform === 'win32' && !win.isDestroyed()) {
        win.flashFrame(false)
      }
    })

    win.on('closed', () => {
      if (this.win === win) this.win = null
    })

    if (this.opts.isDev && this.opts.rendererUrl) {
      void win.loadURL(this.opts.rendererUrl)
    } else {
      void win.loadFile(this.opts.rendererFile)
    }

    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) {
        win.show()
        win.focus()
      }
    })

    this.win = win
    return win
  }

  getWindow(): BrowserWindow | null {
    return this.win && !this.win.isDestroyed() ? this.win : null
  }

  isVisible(): boolean {
    const win = this.getWindow()
    return win ? win.isVisible() : false
  }

  showMainWindow(): void {
    const win = this.win && !this.win.isDestroyed() ? this.win : this.createWindow()
    if (win.isMinimized()) win.restore()
    if (!win.isVisible()) win.show()
    win.focus()
    if (this.opts.isMac) {
      try {
        app.focus({ steal: true })
      } catch {
        // ignore
      }
    }
  }

  hideMainWindow(): void {
    const win = this.getWindow()
    if (win) {
      win.hide()
    }
  }

  minimizeMainWindow(): void {
    const win = this.getWindow()
    if (win && !win.isDestroyed()) win.minimize()
  }

  togglePin(): boolean {
    const win = this.getWindow()
    if (!win) return false
    const next = !win.isAlwaysOnTop()
    win.setAlwaysOnTop(next, this.opts.isMac ? 'floating' : 'normal')
    return next
  }

  flashFrame(): void {
    const win = this.getWindow()
    if (win && process.platform === 'win32') {
      try {
        win.flashFrame(true)
      } catch {
        // ignore
      }
    }
  }

  /** Called from before-quit so the close handler allows real application exit. */
  prepareQuit(): void {
    this.quitting = true
  }
}
