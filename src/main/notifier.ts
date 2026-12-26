import type { Reminder } from '../shared/types'
import { formatClock } from '../shared/time'

export interface NotificationLike {
  on(event: 'click', listener: () => void): unknown
  show(): void
}

export interface NotifierOptions {
  isSupported: () => boolean
  create: (options: { title: string; body: string }) => NotificationLike
  showMainWindow: () => void
  flashFrame?: () => void
  dockBounce?: () => void
  isDisabled?: () => boolean
  logger?: { warn(message: string): void }
}

export function formatNativeNotification(reminder: Reminder): { title: string; body: string } {
  return {
    title: 'DayCue · 到时间了',
    body: `${reminder.title} · ${formatClock(reminder.dueAt)}`
  }
}

/**
 * Native notification + attention helpers. Dependencies are injected so the
 * module can be unit-tested without Electron.
 */
export class Notifier {
  private readonly opts: NotifierOptions

  constructor(options: NotifierOptions) {
    this.opts = options
  }

  notify(reminder: Reminder): boolean {
    if (this.opts.isDisabled?.() === true) return false
    try {
      if (!this.opts.isSupported()) return false
      const notification = this.opts.create(formatNativeNotification(reminder))
      notification.on('click', () => {
        try {
          this.opts.showMainWindow()
        } catch {
          this.opts.logger?.warn('[notifier] Notification click handler failed.')
        }
      })
      notification.show()
      return true
    } catch {
      this.opts.logger?.warn('[notifier] Unable to construct or show a system notification.')
      return false
    }
  }

  /** Bring the app to the user's attention; each hook is isolated. */
  focusWindow(): void {
    try {
      this.opts.showMainWindow()
    } catch {
      // ignore
    }
    try {
      this.opts.flashFrame?.()
    } catch {
      // ignore
    }
    try {
      this.opts.dockBounce?.()
    } catch {
      // ignore
    }
  }
}
