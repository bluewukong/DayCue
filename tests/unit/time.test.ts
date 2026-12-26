import { describe, expect, it } from 'vitest'
import {
  codePointLength,
  formatClock,
  formatCountdown,
  formatDateLabel,
  formatDayTag,
  formatDurationMinutes,
  formatFullDateForAria,
  formatRelativeShort,
  formatRemainingSpoken
} from '../../src/shared/time'

const NOW = new Date(2026, 11, 26, 14, 0, 0).getTime()

describe('time helpers', () => {
  it('counts unicode code points rather than UTF-16 units', () => {
    expect(codePointLength('关火')).toBe(2)
    expect(codePointLength('关火😀')).toBe(3)
    expect(codePointLength('')).toBe(0)
  })

  it('formats clock in 24h local time', () => {
    expect(formatClock(new Date(2026, 11, 26, 9, 5, 30).getTime())).toBe('09:05')
    expect(formatClock(new Date(2026, 11, 26, 14, 20, 59).getTime())).toBe('14:20')
    expect(formatClock(new Date(2026, 11, 26, 0, 0, 0).getTime())).toBe('00:00')
  })

  it('formats today/tomorrow tags and a defensive date for further days', () => {
    expect(formatDayTag(new Date(2026, 11, 26, 23, 59).getTime(), NOW)).toBe('今天')
    expect(formatDayTag(new Date(2026, 11, 27, 0, 1).getTime(), NOW)).toBe('明天')
    expect(formatDayTag(new Date(2026, 11, 28, 9, 0).getTime(), NOW)).toBe('12 月 28 日')
    expect(formatDayTag(new Date(2026, 11, 25, 9, 0).getTime(), NOW)).toBe('12 月 25 日')
  })

  it('formats date label', () => {
    expect(formatDateLabel(NOW)).toBe('12 月 26 日 · 周六')
    expect(formatFullDateForAria(NOW)).toBe('2026 年 12 月 26 日 周六')
  })

  it('formats relative phrases with ceiling semantics', () => {
    expect(formatRelativeShort(0)).toBe('已到时间')
    expect(formatRelativeShort(-500)).toBe('已到时间')
    expect(formatRelativeShort(1)).toBe('1 秒后')
    expect(formatRelativeShort(1000)).toBe('1 秒后')
    expect(formatRelativeShort(59_000)).toBe('59 秒后')
    expect(formatRelativeShort(59_500)).toBe('1 分钟后')
    expect(formatRelativeShort(60_000)).toBe('1 分钟后')
    expect(formatRelativeShort(18 * 60_000)).toBe('18 分钟后')
    expect(formatRelativeShort(59 * 60_000)).toBe('59 分钟后')
    expect(formatRelativeShort(60 * 60_000)).toBe('1 小时后')
    expect(formatRelativeShort(90 * 60_000)).toBe('1 小时 30 分钟后')
    expect(formatRelativeShort(2 * 3_600_000 + 18 * 60_000)).toBe('2 小时 18 分钟后')
    expect(formatRelativeShort(24 * 3_600_000)).toBe('24 小时后')
  })

  it('formats whole-minute durations for the quick timer slider', () => {
    expect(formatDurationMinutes(1)).toBe('1 分钟')
    expect(formatDurationMinutes(45)).toBe('45 分钟')
    expect(formatDurationMinutes(60)).toBe('1 小时')
    expect(formatDurationMinutes(90)).toBe('1 小时 30 分钟')
    expect(formatDurationMinutes(1440)).toBe('24 小时')
    expect(formatDurationMinutes(0)).toBe('1 分钟')
    expect(formatDurationMinutes(Number.NaN)).toBe('1 分钟')
  })

  it('formats countdown MM:SS under one hour and H:MM:SS from one hour', () => {
    expect(formatCountdown(-100)).toBe('00:00')
    expect(formatCountdown(0)).toBe('00:00')
    expect(formatCountdown(1)).toBe('00:01')
    expect(formatCountdown(59_001)).toBe('01:00')
    expect(formatCountdown(18 * 60_000 + 42_000)).toBe('18:42')
    expect(formatCountdown(3_599_000)).toBe('59:59')
    expect(formatCountdown(3_599_500)).toBe('1:00:00')
    expect(formatCountdown(3_600_000)).toBe('1:00:00')
    expect(formatCountdown(2 * 3_600_000 + 18 * 60_000 + 42_000)).toBe('2:18:42')
    expect(formatCountdown(83_000_000)).toBe('23:03:20')
  })

  it('formats spoken remaining time for aria summaries', () => {
    expect(formatRemainingSpoken(-1)).toBe('已到时间')
    expect(formatRemainingSpoken(1_000)).toBe('还剩 1 秒')
    expect(formatRemainingSpoken(59_200)).toBe('还剩 1 分钟')
    expect(formatRemainingSpoken(18 * 60_000)).toBe('还剩 18 分钟')
    expect(formatRemainingSpoken(60 * 60_000)).toBe('还剩 1 小时')
    expect(formatRemainingSpoken(2 * 3_600_000 + 18 * 60_000)).toBe('还剩 2 小时 18 分钟')
  })
})
