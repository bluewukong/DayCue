import { randomUUID } from 'node:crypto'
import { TICK_MS } from '../shared/constants'
import { parseReminderInput } from '../shared/parser'
import {
  applyDue,
  cancelReminder,
  completeReminder,
  createReminderFromSchedule,
  getRingingQueue,
  snoozeReminder,
  sortReminders
} from '../shared/reminders'
import type {
  ActionErrorCode,
  ActionResponse,
  CreateErrorCode,
  CreateReminderResult,
  Reminder,
  ReminderSnapshot
} from '../shared/types'
import { getSnoozeMs } from './platform'
import type { ReminderStore } from './store'

export const ACTION_MESSAGES: Record<ActionErrorCode, string> = {
  not_found: '这条提醒已经不存在了。',
  already_ringing: '这条提醒已经到点了，请先处理响铃。',
  not_ringing: '这条提醒当前不在响铃状态。',
  store_error: '无法保存到本机，请检查磁盘空间或权限后重试。',
  invalid_request: '请求格式不正确，请重试。'
}

export const STORE_ERROR_MESSAGE = ACTION_MESSAGES.store_error

export interface ReminderServiceStore {
  load(): Reminder[]
  save(reminders: readonly Reminder[]): void
}

export interface ReminderServiceOptions {
  store: ReminderServiceStore | ReminderStore
  now?: () => number
  tickMs?: number
  snoozeMs?: () => number
  makeId?: () => string
  logger?: { warn(message: string): void }
  onDue?: (reminder: Reminder) => void
  onChange?: (snapshot: ReminderSnapshot) => void
}

function cloneReminder(r: Reminder): Reminder {
  return { ...r }
}

function actionError(code: ActionErrorCode): { ok: false; error: { code: ActionErrorCode; message: string } } {
  return { ok: false, error: { code, message: ACTION_MESSAGES[code] } }
}

/**
 * Main-process authority for reminders and scheduling.
 * - User-initiated mutations are persisted before memory/broadcast update.
 * - Due transitions notify first; a failed save marks the service dirty and retries on later ticks.
 */
export class ReminderService {
  private readonly store: ReminderServiceStore
  private readonly now: () => number
  private readonly tickMs: number
  private readonly snoozeMs: () => number
  private readonly makeId: () => string
  private readonly logger: { warn(message: string): void }
  private readonly onDue?: (reminder: Reminder) => void
  private readonly onChange?: (snapshot: ReminderSnapshot) => void

  private reminders: Reminder[] = []
  private timer: ReturnType<typeof setInterval> | null = null
  private initialized = false
  private startupFlushed = false
  private dirty = false
  private dirtyWarned = false

  constructor(options: ReminderServiceOptions) {
    this.store = options.store
    this.now = options.now ?? (() => Date.now())
    this.tickMs = options.tickMs ?? TICK_MS
    this.snoozeMs = options.snoozeMs ?? getSnoozeMs
    this.makeId = options.makeId ?? (() => randomUUID())
    this.logger = options.logger ?? console
    this.onDue = options.onDue
    this.onChange = options.onChange
  }

  init(): void {
    if (this.initialized) return
    let loaded: Reminder[] = []
    try {
      loaded = this.store.load()
    } catch {
      this.logger.warn('[service] Failed to load reminders; starting empty.')
      loaded = []
    }
    const now = this.now()
    const applied = applyDue(loaded, now)
    this.reminders = applied.reminders
    if (applied.newlyRinging.length > 0) {
      try {
        this.store.save(this.reminders)
        this.dirty = false
      } catch {
        this.dirty = true
        this.dirtyWarned = true
        this.logger.warn('[service] Unable to persist overdue transitions on startup; will retry.')
      }
    }
    this.initialized = true
    this.timer = setInterval(() => this.tick(), this.tickMs)
  }

  /** Notify startup ringing reminders once, after the window is ready. */
  flushStartupRinging(): void {
    if (this.startupFlushed) return
    this.startupFlushed = true
    for (const r of getRingingQueue(this.reminders)) {
      this.safeOnDue(r)
    }
  }

  tick(): void {
    if (!this.initialized) return
    this.tickAt(this.now())
  }

  dispose(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    this.initialized = false
  }

  getSnapshot(): ReminderSnapshot {
    return this.buildSnapshot(this.now())
  }

  create(text: string, defaultDurationMs?: number): CreateReminderResult {
    if (!this.initialized) this.init()
    if (typeof text !== 'string') {
      return { ok: false, error: { code: 'invalid_request', message: ACTION_MESSAGES.invalid_request } }
    }
    const now = this.now()
    const parsed = parseReminderInput(text, now, { defaultDurationMs })
    if (!parsed.ok) {
      return { ok: false, error: { code: parsed.code as CreateErrorCode, message: parsed.message } }
    }
    const reminder = createReminderFromSchedule(parsed, now, this.makeId())
    const next = sortReminders([...this.reminders, reminder])
    try {
      this.store.save(next)
    } catch {
      return { ok: false, error: { code: 'store_error', message: STORE_ERROR_MESSAGE } }
    }
    this.reminders = next
    this.dirty = false
    this.dirtyWarned = false
    const snapshot = this.buildSnapshot(now)
    this.onChange?.(snapshot)
    return { ok: true, reminder: cloneReminder(reminder), snapshot: this.buildSnapshot(now) }
  }

  cancel(id: string): ActionResponse {
    if (!this.initialized) this.init()
    if (typeof id !== 'string') return actionError('invalid_request')
    const now = this.now()
    this.tickAt(now)
    if (!this.reminders.some((r) => r.id === id)) return actionError('not_found')
    const res = cancelReminder(this.reminders, id, now)
    if (!res.ok) {
      return actionError(res.code === 'not_found' ? 'not_found' : 'already_ringing')
    }
    try {
      this.store.save(res.reminders)
    } catch {
      return actionError('store_error')
    }
    this.reminders = res.reminders
    this.dirty = false
    this.dirtyWarned = false
    const snapshot = this.buildSnapshot(now)
    this.onChange?.(snapshot)
    return { ok: true, snapshot }
  }

  complete(id: string): ActionResponse {
    if (!this.initialized) this.init()
    if (typeof id !== 'string') return actionError('invalid_request')
    const now = this.now()
    this.tickAt(now)
    if (!this.reminders.some((r) => r.id === id)) {
      // Idempotent: a completed reminder is already gone.
      return { ok: true, snapshot: this.buildSnapshot(now) }
    }
    const res = completeReminder(this.reminders, id)
    if (!res.ok) return actionError('not_ringing')
    try {
      this.store.save(res.reminders)
    } catch {
      return actionError('store_error')
    }
    this.reminders = res.reminders
    this.dirty = false
    this.dirtyWarned = false
    const snapshot = this.buildSnapshot(now)
    this.onChange?.(snapshot)
    return { ok: true, snapshot }
  }

  snooze(id: string): ActionResponse {
    if (!this.initialized) this.init()
    if (typeof id !== 'string') return actionError('invalid_request')
    const now = this.now()
    this.tickAt(now)
    if (!this.reminders.some((r) => r.id === id)) return actionError('not_found')
    const res = snoozeReminder(this.reminders, id, now, this.snoozeMs())
    if (!res.ok) return actionError(res.code === 'not_found' ? 'not_found' : 'not_ringing')
    try {
      this.store.save(res.reminders)
    } catch {
      return actionError('store_error')
    }
    this.reminders = res.reminders
    this.dirty = false
    this.dirtyWarned = false
    const snapshot = this.buildSnapshot(now)
    this.onChange?.(snapshot)
    return { ok: true, snapshot, reminder: cloneReminder(res.reminder) }
  }

  /** Exposed for deterministic tests: transition due reminders at an explicit timestamp. */
  tickAt(now: number): void {
    const applied = applyDue(this.reminders, now)
    if (applied.newlyRinging.length > 0) {
      this.reminders = applied.reminders
      this.onChange?.(this.buildSnapshot(now))
      for (const r of applied.newlyRinging) this.safeOnDue(r)
      try {
        this.store.save(this.reminders)
        this.dirty = false
        this.dirtyWarned = false
      } catch {
        if (!this.dirtyWarned) {
          this.logger.warn('[service] Unable to persist due transitions; will retry.')
          this.dirtyWarned = true
        }
        this.dirty = true
      }
      return
    }
    if (this.dirty) {
      try {
        this.store.save(this.reminders)
        this.dirty = false
        this.dirtyWarned = false
      } catch {
        // keep dirty; retry on next tick
      }
    }
  }

  private safeOnDue(reminder: Reminder): void {
    try {
      this.onDue?.(cloneReminder(reminder))
    } catch {
      this.logger.warn('[service] onDue handler failed; continuing with the queue.')
    }
  }

  private buildSnapshot(now: number): ReminderSnapshot {
    return {
      reminders: sortReminders(this.reminders).map(cloneReminder),
      now
    }
  }
}
