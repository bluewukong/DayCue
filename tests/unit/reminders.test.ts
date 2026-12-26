import { describe, expect, it } from 'vitest'
import {
  applyDue,
  cancelReminder,
  completeReminder,
  createReminderFromSchedule,
  getNextScheduled,
  getRingingQueue,
  getScheduled,
  progressFraction,
  sanitizeReminder,
  snoozeReminder,
  sortReminders
} from '../../src/shared/reminders'
import type { ParsedSchedule, Reminder } from '../../src/shared/types'

const NOW = 1_800_000_000_000
const MIN = 60_000
const HOUR = 3_600_000

function make(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 'id-1',
    title: '关火',
    dueAt: NOW + 20 * MIN,
    createdAt: NOW,
    timerStartedAt: NOW,
    status: 'scheduled',
    snoozeCount: 0,
    timeSource: 'explicit',
    ...overrides
  }
}

function schedule(overrides: Partial<ParsedSchedule> = {}): ParsedSchedule {
  return {
    dueAt: NOW + 10 * MIN,
    title: '交周报',
    timeKind: 'default',
    timeSource: 'default',
    matchedText: '',
    ...overrides
  }
}

describe('createReminderFromSchedule', () => {
  it('creates a scheduled reminder with exact fields', () => {
    const r = createReminderFromSchedule(schedule(), NOW, 'uuid-1')
    expect(r).toEqual({
      id: 'uuid-1',
      title: '交周报',
      dueAt: NOW + 10 * MIN,
      createdAt: NOW,
      timerStartedAt: NOW,
      status: 'scheduled',
      snoozeCount: 0,
      timeSource: 'default'
    })
  })

  it('preserves explicit source and clock due time', () => {
    const s = schedule({ dueAt: NOW + 5 * HOUR, title: '开会', timeKind: 'clock', timeSource: 'explicit', matchedText: '晚上7点' })
    const r = createReminderFromSchedule(s, NOW, 'uuid-2')
    expect(r.timeSource).toBe('explicit')
    expect(r.title).toBe('开会')
    expect(r.dueAt).toBe(NOW + 5 * HOUR)
    expect(r.createdAt).toBe(NOW)
    expect(r.timerStartedAt).toBe(NOW)
  })
})

describe('sortReminders and selectors', () => {
  const a = make({ id: 'b', dueAt: NOW + 10 * MIN, createdAt: NOW })
  const b = make({ id: 'a', dueAt: NOW + 10 * MIN, createdAt: NOW })
  const c = make({ id: 'c', dueAt: NOW + 5 * MIN, createdAt: NOW + 5 * MIN })
  const d = make({ id: 'd', dueAt: NOW + 10 * MIN, createdAt: NOW - 5 * MIN })
  const r1 = make({ id: 'r1', dueAt: NOW + 2 * MIN, status: 'ringing', createdAt: NOW - 1 })
  const r2 = make({ id: 'r2', dueAt: NOW + 2 * MIN, status: 'ringing', createdAt: NOW - 2 })

  it('sorts by dueAt, createdAt, then id without mutating input', () => {
    const input = [a, b, c, d]
    const sorted = sortReminders(input)
    expect(sorted.map((r) => r.id)).toEqual(['c', 'd', 'a', 'b'])
    expect(input.map((r) => r.id)).toEqual(['b', 'a', 'c', 'd'])
  })

  it('selects ringing queue, next scheduled, and scheduled list', () => {
    const all = [a, b, c, r1, r2]
    expect(getRingingQueue(all).map((r) => r.id)).toEqual(['r2', 'r1'])
    expect(getScheduled(all).map((r) => r.id)).toEqual(['c', 'a', 'b'])
    expect(getNextScheduled(all)?.id).toBe('c')
    expect(getNextScheduled([r1])).toBeNull()
    expect(getNextScheduled([])).toBeNull()
  })
})

describe('applyDue', () => {
  it('moves exactly due/overdue scheduled reminders to ringing once', () => {
    const dueNow = make({ id: 'due-now', dueAt: NOW })
    const overdue = make({ id: 'overdue', dueAt: NOW - 500 })
    const future = make({ id: 'future', dueAt: NOW + 1 })
    const already = make({ id: 'already', dueAt: NOW - 500, status: 'ringing' })
    const res = applyDue([future, overdue, already, dueNow], NOW)
    expect(res.newlyRinging.map((r) => r.id)).toEqual(['overdue', 'due-now'])
    expect(res.reminders.map((r) => r.id)).toEqual(['already', 'overdue', 'due-now', 'future'])
    expect(res.reminders.find((r) => r.id === 'already')?.status).toBe('ringing')
    expect(res.reminders.find((r) => r.id === 'future')?.status).toBe('scheduled')
  })

  it('returns no newly ringing when nothing is due and does not mutate input', () => {
    const input = [make({ id: 'x', dueAt: NOW + 10_000 })]
    const res = applyDue(input, NOW)
    expect(res.newlyRinging).toEqual([])
    expect(res.reminders).toEqual(input)
    expect(input[0]?.status).toBe('scheduled')
  })
})

describe('cancelReminder', () => {
  it('removes a future scheduled reminder', () => {
    const r = make({ id: 'a', dueAt: NOW + MIN })
    const res = cancelReminder([r], 'a', NOW)
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.reminders).toEqual([])
  })

  it('refuses when already due (race) and when already ringing', () => {
    const race = make({ id: 'race', dueAt: NOW })
    const ringing = make({ id: 'ring', status: 'ringing', dueAt: NOW - 1 })
    const resRace = cancelReminder([race], 'race', NOW)
    expect(resRace.ok).toBe(false)
    if (!resRace.ok) expect(resRace.code).toBe('already_ringing')
    expect(resRace.reminders.map((r) => r.id)).toEqual(['race'])
    const resRing = cancelReminder([ringing], 'ring', NOW)
    expect(resRing.ok).toBe(false)
    if (!resRing.ok) expect(resRing.code).toBe('already_ringing')
  })

  it('returns not_found for unknown id', () => {
    const res = cancelReminder([make()], 'missing', NOW)
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.code).toBe('not_found')
  })
})

describe('completeReminder', () => {
  it('physically removes a ringing reminder and reports removed', () => {
    const ring = make({ id: 'r', status: 'ringing', dueAt: NOW - 10 })
    const keep = make({ id: 'k', dueAt: NOW + 10 * MIN })
    const res = completeReminder([ring, keep], 'r')
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.removed).toBe(true)
      expect(res.reminders.map((x) => x.id)).toEqual(['k'])
    }
  })

  it('is idempotent for a missing id', () => {
    const input = [make({ id: 'k' })]
    const res = completeReminder(input, 'gone')
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.removed).toBe(false)
      expect(res.reminders.map((x) => x.id)).toEqual(['k'])
    }
  })

  it('rejects completing a scheduled reminder', () => {
    const res = completeReminder([make({ id: 's', status: 'scheduled' })], 's')
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.code).toBe('not_ringing')
  })
})

describe('snoozeReminder', () => {
  it('returns a ringing reminder to scheduled with a fresh 5 minute cycle', () => {
    const ring = make({
      id: 'r',
      status: 'ringing',
      dueAt: NOW - 1000,
      timerStartedAt: NOW - 20 * MIN,
      snoozeCount: 0,
      timeSource: 'explicit'
    })
    const keep = make({ id: 'k', dueAt: NOW + 30 * MIN })
    const laterNow = NOW + 5000
    const res = snoozeReminder([ring, keep], 'r', laterNow, 300_000)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.reminder).toMatchObject({
        id: 'r',
        dueAt: laterNow + 300_000,
        timerStartedAt: laterNow,
        status: 'scheduled',
        snoozeCount: 1,
        timeSource: 'explicit'
      })
      expect(res.reminders.map((r) => r.id)).toEqual(['r', 'k'])
      expect(res.reminders.find((r) => r.id === 'r')?.status).toBe('scheduled')
    }
  })

  it('allows repeated snoozes and increments count (no 24h/creation cap)', () => {
    let list = [make({ id: 'r', status: 'scheduled', snoozeCount: 5, dueAt: NOW + 300_000 })]
    let now = NOW
    for (let i = 0; i < 3; i += 1) {
      now += 300_000
      list = applyDue(list, now).reminders
      expect(list[0]?.status).toBe('ringing')
      const res = snoozeReminder(list, 'r', now, 300_000)
      expect(res.ok).toBe(true)
      if (res.ok) list = res.reminders
      expect(list[0]?.status).toBe('scheduled')
    }
    expect(list[0]?.snoozeCount).toBe(8)
    expect(list[0]?.dueAt).toBe(now + 300_000)
    expect(list[0]?.timerStartedAt).toBe(now)
  })

  it('rejects scheduled, missing, and second snooze after success', () => {
    const resScheduled = snoozeReminder([make({ id: 's', status: 'scheduled' })], 's', NOW, 300_000)
    expect(resScheduled.ok).toBe(false)
    if (!resScheduled.ok) expect(resScheduled.code).toBe('not_ringing')
    const resMissing = snoozeReminder([make({ id: 's' })], 'nope', NOW, 300_000)
    expect(resMissing.ok).toBe(false)
    if (!resMissing.ok) expect(resMissing.code).toBe('not_found')
    const first = snoozeReminder([make({ id: 'r', status: 'ringing' })], 'r', NOW, 300_000)
    expect(first.ok).toBe(true)
    if (first.ok) {
      const second = snoozeReminder(first.reminders, 'r', NOW + 1000, 300_000)
      expect(second.ok).toBe(false)
      if (!second.ok) expect(second.code).toBe('not_ringing')
    }
  })
})

describe('progressFraction', () => {
  const r = make({ timerStartedAt: NOW, dueAt: NOW + 10 * MIN })
  it('returns 1 at cycle start, 0.5 at half, 0 after due', () => {
    expect(progressFraction(r, NOW)).toBe(1)
    expect(progressFraction(r, NOW + 5 * MIN)).toBeCloseTo(0.5, 6)
    expect(progressFraction(r, NOW + 10 * MIN)).toBe(0)
    expect(progressFraction(r, NOW + 20 * MIN)).toBe(0)
    expect(progressFraction(r, NOW - 5 * MIN)).toBe(1)
  })
  it('guards zero/negative cycle duration', () => {
    expect(progressFraction(make({ timerStartedAt: NOW, dueAt: NOW }), NOW)).toBe(0)
    expect(progressFraction(make({ timerStartedAt: NOW + 10, dueAt: NOW }), NOW)).toBe(0)
  })
})

describe('sanitizeReminder', () => {
  const valid = make()

  it('accepts a valid reminder and trims title/id', () => {
    const res = sanitizeReminder({ ...valid, id: ' id-1 ', title: ' 关火 ' })
    expect(res).toEqual(valid)
  })

  it('does not re-check the creation-time 24h bound or dueAt > now on load', () => {
    expect(sanitizeReminder({ ...valid, dueAt: NOW + 48 * HOUR })).not.toBeNull()
    expect(sanitizeReminder({ ...valid, dueAt: NOW - 48 * HOUR, timerStartedAt: NOW - 48 * HOUR })).not.toBeNull()
  })

  it('drops invalid fields', () => {
    const bads: unknown[] = [
      null,
      [],
      'x',
      { ...valid, id: '' },
      { ...valid, id: 'x'.repeat(65) },
      { ...valid, title: '' },
      { ...valid, title: '   ' },
      { ...valid, title: '😀'.repeat(61) },
      { ...valid, title: 123 },
      { ...valid, dueAt: NOW + 0.5 },
      { ...valid, dueAt: Number.NaN },
      { ...valid, dueAt: -1 },
      { ...valid, createdAt: 0 },
      { ...valid, timerStartedAt: 0 },
      { ...valid, timerStartedAt: valid.dueAt + 1 },
      { ...valid, status: 'completed' },
      { ...valid, snoozeCount: -1 },
      { ...valid, snoozeCount: 1.5 },
      { ...valid, timeSource: 'other' },
      { ...valid, timeSource: undefined }
    ]
    for (const bad of bads) expect(sanitizeReminder(bad), JSON.stringify(bad)).toBeNull()
  })

  it('accepts exactly 60 code point title', () => {
    expect(sanitizeReminder({ ...valid, title: '😀'.repeat(60) })).not.toBeNull()
  })
})
