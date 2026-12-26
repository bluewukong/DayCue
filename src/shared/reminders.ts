import { MAX_TITLE_CODE_POINTS } from './constants'
import type { ParsedSchedule, Reminder, ReminderStatus, TimeSource } from './types'
import { codePointLength } from './time'

export function compareReminders(a: Reminder, b: Reminder): number {
  if (a.dueAt !== b.dueAt) return a.dueAt - b.dueAt
  if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt
  if (a.id < b.id) return -1
  if (a.id > b.id) return 1
  return 0
}

export function sortReminders(reminders: readonly Reminder[]): Reminder[] {
  return [...reminders].sort(compareReminders)
}

export function createReminderFromSchedule(schedule: ParsedSchedule, now: number, id: string): Reminder {
  return {
    id,
    title: schedule.title,
    dueAt: schedule.dueAt,
    createdAt: now,
    timerStartedAt: now,
    status: 'scheduled',
    snoozeCount: 0,
    timeSource: schedule.timeSource
  }
}

export interface ApplyDueResult {
  reminders: Reminder[]
  newlyRinging: Reminder[]
}

export function applyDue(reminders: readonly Reminder[], now: number): ApplyDueResult {
  const next: Reminder[] = []
  const newlyRinging: Reminder[] = []
  for (const r of reminders) {
    if (r.status === 'scheduled' && r.dueAt <= now) {
      const changed: Reminder = { ...r, status: 'ringing' }
      next.push(changed)
      newlyRinging.push(changed)
    } else {
      next.push(r)
    }
  }
  return { reminders: sortReminders(next), newlyRinging: sortReminders(newlyRinging) }
}

export type CancelResult =
  | { ok: true; reminders: Reminder[] }
  | { ok: false; code: 'not_found' | 'already_ringing'; reminders: Reminder[] }

export function cancelReminder(reminders: readonly Reminder[], id: string, now: number): CancelResult {
  const found = reminders.find((r) => r.id === id)
  if (!found) return { ok: false, code: 'not_found', reminders: sortReminders(reminders) }
  if (found.status !== 'scheduled' || found.dueAt <= now) {
    return { ok: false, code: 'already_ringing', reminders: sortReminders(reminders) }
  }
  return { ok: true, reminders: sortReminders(reminders.filter((r) => r.id !== id)) }
}

export type CompleteResult =
  | { ok: true; reminders: Reminder[]; removed: boolean }
  | { ok: false; code: 'not_ringing'; reminders: Reminder[] }

export function completeReminder(reminders: readonly Reminder[], id: string): CompleteResult {
  const found = reminders.find((r) => r.id === id)
  if (!found) return { ok: true, reminders: sortReminders(reminders), removed: false }
  if (found.status !== 'ringing') return { ok: false, code: 'not_ringing', reminders: sortReminders(reminders) }
  return { ok: true, reminders: sortReminders(reminders.filter((r) => r.id !== id)), removed: true }
}

export type SnoozeResult =
  | { ok: true; reminder: Reminder; reminders: Reminder[] }
  | { ok: false; code: 'not_found' | 'not_ringing'; reminders: Reminder[] }

export function snoozeReminder(
  reminders: readonly Reminder[],
  id: string,
  now: number,
  snoozeMs: number
): SnoozeResult {
  const found = reminders.find((r) => r.id === id)
  if (!found) return { ok: false, code: 'not_found', reminders: sortReminders(reminders) }
  if (found.status !== 'ringing') return { ok: false, code: 'not_ringing', reminders: sortReminders(reminders) }
  const updated: Reminder = {
    ...found,
    dueAt: now + snoozeMs,
    timerStartedAt: now,
    status: 'scheduled',
    snoozeCount: found.snoozeCount + 1
  }
  const next = reminders.map((r) => (r.id === id ? updated : r))
  return { ok: true, reminder: updated, reminders: sortReminders(next) }
}

export function getRingingQueue(reminders: readonly Reminder[]): Reminder[] {
  return sortReminders(reminders.filter((r) => r.status === 'ringing'))
}

export function getScheduled(reminders: readonly Reminder[]): Reminder[] {
  return sortReminders(reminders.filter((r) => r.status === 'scheduled'))
}

export function getNextScheduled(reminders: readonly Reminder[]): Reminder | null {
  return getScheduled(reminders)[0] ?? null
}

export function progressFraction(reminder: Reminder, now: number): number {
  const denom = reminder.dueAt - reminder.timerStartedAt
  if (denom <= 0) return 0
  const f = (reminder.dueAt - now) / denom
  if (!Number.isFinite(f)) return 0
  return Math.min(1, Math.max(0, f))
}

function isFiniteInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value)
}

/**
 * Validate a persisted reminder using the load-time rules in data-model.md §2.3.
 * Note: the creation-time 24h bound and dueAt > now are intentionally NOT checked.
 */
export function sanitizeReminder(raw: unknown): Reminder | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (typeof r['id'] !== 'string') return null
  const id = r['id'].trim()
  if (id.length === 0 || id.length > 64) return null
  if (typeof r['title'] !== 'string') return null
  const title = r['title'].trim()
  const titleLen = codePointLength(title)
  if (titleLen < 1 || titleLen > MAX_TITLE_CODE_POINTS) return null
  if (!isFiniteInteger(r['dueAt']) || r['dueAt'] <= 0) return null
  if (!isFiniteInteger(r['createdAt']) || r['createdAt'] <= 0) return null
  if (!isFiniteInteger(r['timerStartedAt']) || r['timerStartedAt'] <= 0) return null
  if (r['timerStartedAt'] > r['dueAt']) return null
  const status = r['status']
  if (status !== 'scheduled' && status !== 'ringing') return null
  if (!isFiniteInteger(r['snoozeCount']) || r['snoozeCount'] < 0) return null
  const timeSource = r['timeSource']
  if (timeSource !== 'explicit' && timeSource !== 'default') return null
  return {
    id,
    title,
    dueAt: r['dueAt'],
    createdAt: r['createdAt'],
    timerStartedAt: r['timerStartedAt'],
    status: status as ReminderStatus,
    snoozeCount: r['snoozeCount'],
    timeSource: timeSource as TimeSource
  }
}
