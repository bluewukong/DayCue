import { describe, expect, it, vi } from 'vitest'
import { Notifier, formatNativeNotification } from '../../src/main/notifier'
import type { Reminder } from '../../src/shared/types'

const DUE = new Date(2026, 11, 26, 14, 20, 0).getTime()

function reminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 'r1',
    title: '关火',
    dueAt: DUE,
    createdAt: DUE - 20 * 60_000,
    timerStartedAt: DUE - 20 * 60_000,
    status: 'ringing',
    snoozeCount: 0,
    timeSource: 'explicit',
    ...overrides
  }
}

interface FakeNotification {
  options: { title: string; body: string }
  shown: number
  listeners: Array<() => void>
  on: (event: 'click', listener: () => void) => FakeNotification
  show: () => void
  click: () => void
}

function makeHarness(overrides: {
  disabled?: boolean
  supported?: boolean
  createThrows?: boolean
  showThrows?: boolean
  flashThrows?: boolean
  bounceThrows?: boolean
  mainThrows?: boolean
} = {}) {
  const notifications: FakeNotification[] = []
  const created: Array<{ title: string; body: string }> = []
  const showMainWindow = vi.fn(() => {
    if (overrides.mainThrows) throw new Error('main failed')
  })
  const flashFrame = vi.fn(() => {
    if (overrides.flashThrows) throw new Error('flash failed')
  })
  const dockBounce = vi.fn(() => {
    if (overrides.bounceThrows) throw new Error('bounce failed')
  })
  const warn = vi.fn()
  let id = 0
  const notifier = new Notifier({
    isSupported: () => overrides.supported ?? true,
    isDisabled: () => overrides.disabled ?? false,
    create: (options) => {
      created.push(options)
      if (overrides.createThrows) throw new Error('create failed')
      const n: FakeNotification = {
        options,
        shown: 0,
        listeners: [],
        on(event, listener) {
          if (event === 'click') n.listeners.push(listener)
          return n
        },
        show() {
          n.shown += 1
          if (overrides.showThrows) throw new Error('show failed')
        },
        click() {
          for (const l of n.listeners) l()
        }
      }
      id += 1
      notifications.push(n)
      return n
    },
    showMainWindow,
    flashFrame,
    dockBounce,
    logger: { warn }
  })
  return { notifier, notifications, created, showMainWindow, flashFrame, dockBounce, warn, nextId: () => id }
}

describe('formatNativeNotification', () => {
  it('formats title and body exactly', () => {
    expect(formatNativeNotification(reminder())).toEqual({
      title: 'DayCue · 到时间了',
      body: '关火 · 14:20'
    })
    expect(formatNativeNotification(reminder({ title: '交周报', dueAt: new Date(2026, 11, 27, 8, 30).getTime() }))).toEqual({
      title: 'DayCue · 到时间了',
      body: '交周报 · 08:30'
    })
  })
})

describe('Notifier.notify', () => {
  it('constructs and shows exactly one notification per call with the formatted payload', () => {
    const h = makeHarness()
    expect(h.notifier.notify(reminder())).toBe(true)
    expect(h.created).toEqual([{ title: 'DayCue · 到时间了', body: '关火 · 14:20' }])
    expect(h.notifications).toHaveLength(1)
    expect(h.notifications[0]?.shown).toBe(1)
    expect(h.notifications[0]?.listeners).toHaveLength(1)
    // notify() alone must not steal focus; focusWindow handles attention.
    expect(h.showMainWindow).not.toHaveBeenCalled()

    expect(h.notifier.notify(reminder({ id: 'r2', title: '交周报' }))).toBe(true)
    expect(h.notifications).toHaveLength(2)
    expect(h.notifications[1]?.shown).toBe(1)
  })

  it('clicking a notification only restores the main window', () => {
    const h = makeHarness()
    h.notifier.notify(reminder())
    h.notifications[0]?.click()
    expect(h.showMainWindow).toHaveBeenCalledTimes(1)
    // A second click on the same notification still only restores the window.
    h.notifications[0]?.click()
    expect(h.showMainWindow).toHaveBeenCalledTimes(2)
    expect(h.warn).not.toHaveBeenCalled()
  })

  it('suppresses construction when disabled or unsupported', () => {
    const disabled = makeHarness({ disabled: true })
    expect(disabled.notifier.notify(reminder())).toBe(false)
    expect(disabled.created).toEqual([])
    const unsupported = makeHarness({ supported: false })
    expect(unsupported.notifier.notify(reminder())).toBe(false)
    expect(unsupported.created).toEqual([])
  })

  it('never throws when construction/show fails', () => {
    const createFail = makeHarness({ createThrows: true })
    expect(createFail.notifier.notify(reminder())).toBe(false)
    expect(createFail.warn).toHaveBeenCalledTimes(1)
    expect(createFail.warn.mock.calls[0]?.[0]).not.toContain('关火')

    const showFail = makeHarness({ showThrows: true })
    expect(showFail.notifier.notify(reminder())).toBe(false)
    expect(showFail.warn).toHaveBeenCalledTimes(1)
  })
})

describe('Notifier.focusWindow', () => {
  it('calls show, flash and dock bounce hooks once each', () => {
    const h = makeHarness()
    h.notifier.focusWindow()
    expect(h.showMainWindow).toHaveBeenCalledTimes(1)
    expect(h.flashFrame).toHaveBeenCalledTimes(1)
    expect(h.dockBounce).toHaveBeenCalledTimes(1)
  })

  it('isolates hook failures so the remaining attention signals still run', () => {
    const h = makeHarness({ mainThrows: true, flashThrows: true, bounceThrows: true })
    expect(() => h.notifier.focusWindow()).not.toThrow()
    expect(h.showMainWindow).toHaveBeenCalledTimes(1)
    expect(h.flashFrame).toHaveBeenCalledTimes(1)
    expect(h.dockBounce).toHaveBeenCalledTimes(1)
  })
})
