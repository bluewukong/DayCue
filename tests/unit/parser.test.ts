import { describe, expect, it } from 'vitest'
import { PARSER_MESSAGES, parseReminderInput } from '../../src/shared/parser'
import { HORIZON_MS } from '../../src/shared/constants'
import type { ParserErrorCode, TimeKind, TimeSource } from '../../src/shared/types'

const at = (y: number, monthIndex: number, d: number, h = 0, min = 0, s = 0, ms = 0): number =>
  new Date(y, monthIndex, d, h, min, s, ms).getTime()

const NOW = at(2026, 11, 26, 14, 0, 0) // 2026-12-26 14:00 local (Saturday)
const MIN = 60_000
const HOUR = 3_600_000

interface OkCase {
  text: string
  now?: number
  dueAt: number
  title: string
  kind: TimeKind
  source?: TimeSource
}

function expectOk(c: OkCase): void {
  const now = c.now ?? NOW
  const res = parseReminderInput(c.text, now)
  if (!res.ok) {
    throw new Error(`expected ok for "${c.text}", got ${res.code}: ${res.message}`)
  }
  expect(res.dueAt, c.text).toBe(c.dueAt)
  expect(res.title, c.text).toBe(c.title)
  expect(res.timeKind, c.text).toBe(c.kind)
  expect(res.timeSource, c.text).toBe(c.source ?? (c.kind === 'default' ? 'default' : 'explicit'))
  expect(res.dueAt - now, c.text).toBeGreaterThan(0)
  expect(res.dueAt - now, c.text).toBeLessThanOrEqual(HORIZON_MS)
}

function expectErr(text: string, code: ParserErrorCode, now = NOW): void {
  const res = parseReminderInput(text, now)
  if (res.ok) {
    throw new Error(`expected ${code} for "${text}", got ok due=${new Date(res.dueAt).toString()} title=${res.title}`)
  }
  expect(res.code, text).toBe(code)
  expect(res.message, text).toBe(PARSER_MESSAGES[code])
}

describe('parseReminderInput — relative durations', () => {
  const cases: OkCase[] = [
    { text: '20 分钟后关火', dueAt: NOW + 20 * MIN, title: '关火', kind: 'duration' },
    { text: '十分钟后关火', dueAt: NOW + 10 * MIN, title: '关火', kind: 'duration' },
    { text: '半小时后关火', dueAt: NOW + 30 * MIN, title: '关火', kind: 'duration' },
    { text: '半个小时后关火', dueAt: NOW + 30 * MIN, title: '关火', kind: 'duration' },
    { text: '一个半小时后关火', dueAt: NOW + 90 * MIN, title: '关火', kind: 'duration' },
    { text: '两个半小时后关火', dueAt: NOW + 150 * MIN, title: '关火', kind: 'duration' },
    { text: '两小时半后关火', dueAt: NOW + 150 * MIN, title: '关火', kind: 'duration' },
    { text: '一小时半后关火', dueAt: NOW + 90 * MIN, title: '关火', kind: 'duration' },
    { text: '1.5 小时后关火', dueAt: NOW + 90 * MIN, title: '关火', kind: 'duration' },
    { text: '1 小时 30 分钟后关火', dueAt: NOW + 90 * MIN, title: '关火', kind: 'duration' },
    { text: '1小时30分后关火', dueAt: NOW + 90 * MIN, title: '关火', kind: 'duration' },
    { text: '30 秒后关火', dueAt: NOW + 30_000, title: '关火', kind: 'duration' },
    { text: '一刻钟后关火', dueAt: NOW + 15 * MIN, title: '关火', kind: 'duration' },
    { text: '三刻钟后关火', dueAt: NOW + 45 * MIN, title: '关火', kind: 'duration' },
    { text: '24 小时后关火', dueAt: NOW + 24 * HOUR, title: '关火', kind: 'duration' },
    { text: '1440 分钟后关火', dueAt: NOW + 24 * HOUR, title: '关火', kind: 'duration' },
    { text: '半天后关火', dueAt: NOW + 12 * HOUR, title: '关火', kind: 'duration' },
    { text: '一天后关火', dueAt: NOW + 24 * HOUR, title: '关火', kind: 'duration' },
    { text: '30 分钟内提醒我喝水', dueAt: NOW + 30 * MIN, title: '喝水', kind: 'duration' },
    { text: '２０ 分钟后关火', dueAt: NOW + 20 * MIN, title: '关火', kind: 'duration' },
    { text: '20 分钟后，关火', dueAt: NOW + 20 * MIN, title: '关火', kind: 'duration' },
    { text: '20 分钟后', dueAt: NOW + 20 * MIN, title: '计时结束', kind: 'duration' },
    { text: '20 分钟后提醒我', dueAt: NOW + 20 * MIN, title: '计时结束', kind: 'duration' },
    { text: '一个半小时后 记得关火', dueAt: NOW + 90 * MIN, title: '关火', kind: 'duration' },
    { text: '30 分钟后 整理下周会议材料', dueAt: NOW + 30 * MIN, title: '整理下周会议材料', kind: 'duration' },
    { text: '20 分钟后在家拿快递', dueAt: NOW + 20 * MIN, title: '在家拿快递', kind: 'duration' },
    { text: '20 分钟后去开会', dueAt: NOW + 20 * MIN, title: '去开会', kind: 'duration' },
    { text: '20 分钟后提醒我记得带钥匙', dueAt: NOW + 20 * MIN, title: '带钥匙', kind: 'duration' },
    { text: '我 10 分钟后要开会', dueAt: NOW + 10 * MIN, title: '开会', kind: 'duration' },
    { text: '25 分钟后', dueAt: NOW + 25 * MIN, title: '计时结束', kind: 'duration' }
  ]
  it.each(cases)('$text', (c) => expectOk(c))

  it('rejects durations outside the 24h horizon or non-positive', () => {
    expectErr('25 小时后关火', 'too_far')
    expectErr('一天半后关火', 'too_far')
    expectErr('两天后关火', 'too_far')
    expectErr('1441 分钟后关火', 'too_far')
    expectErr('24 小时 0 分 1 秒后关火', 'too_far')
    expectErr('0 分钟后关火', 'past')
  })
})

describe('parseReminderInput — clock times', () => {
  const cases: OkCase[] = [
    { text: '下午 3 点半开会', dueAt: at(2026, 11, 26, 15, 30), title: '开会', kind: 'clock' },
    { text: '下午三点我要去开会', dueAt: at(2026, 11, 26, 15, 0), title: '去开会', kind: 'clock' },
    { text: '下午三点开会', dueAt: at(2026, 11, 26, 15, 0), title: '开会', kind: 'clock' },
    { text: '下午 15 点开会', dueAt: at(2026, 11, 26, 15, 0), title: '开会', kind: 'clock' },
    { text: '3 点开会', dueAt: at(2026, 11, 26, 15, 0), title: '开会', kind: 'clock' },
    { text: '3 点 30 分开会', dueAt: at(2026, 11, 26, 15, 30), title: '开会', kind: 'clock' },
    { text: '3 点 30 开会', dueAt: at(2026, 11, 26, 15, 30), title: '开会', kind: 'clock' },
    { text: '3 点整开会', dueAt: at(2026, 11, 26, 15, 0), title: '开会', kind: 'clock' },
    { text: '三点一刻开会', dueAt: at(2026, 11, 26, 15, 15), title: '开会', kind: 'clock' },
    { text: '三点三刻开会', dueAt: at(2026, 11, 26, 15, 45), title: '开会', kind: 'clock' },
    { text: '15:30 开会', dueAt: at(2026, 11, 26, 15, 30), title: '开会', kind: 'clock' },
    { text: '3:5 开会', dueAt: at(2026, 11, 26, 15, 5), title: '开会', kind: 'clock' },
    { text: '明早 8 点半交周报', dueAt: at(2026, 11, 27, 8, 30), title: '交周报', kind: 'clock' },
    { text: '明天 8 点交周报', dueAt: at(2026, 11, 27, 8, 0), title: '交周报', kind: 'clock' },
    { text: '明早八点半提醒我交周报', dueAt: at(2026, 11, 27, 8, 30), title: '交周报', kind: 'clock' },
    { text: '明早 8 点，交周报', dueAt: at(2026, 11, 27, 8, 0), title: '交周报', kind: 'clock' },
    { text: '今晚 8 点吃药', dueAt: at(2026, 11, 26, 20, 0), title: '吃药', kind: 'clock' },
    { text: '晚上 8 点吃药', dueAt: at(2026, 11, 26, 20, 0), title: '吃药', kind: 'clock' },
    { text: '晚上 8 点吃药', now: at(2026, 11, 26, 21, 0), dueAt: at(2026, 11, 27, 20, 0), title: '吃药', kind: 'clock' },
    { text: '下午 3 点开会', now: at(2026, 11, 26, 16, 0), dueAt: at(2026, 11, 27, 15, 0), title: '开会', kind: 'clock' },
    { text: '3 点开会', now: at(2026, 11, 26, 17, 0), dueAt: at(2026, 11, 27, 3, 0), title: '开会', kind: 'clock' },
    { text: '12 点开会', now: at(2026, 11, 26, 13, 0), dueAt: at(2026, 11, 27, 0, 0), title: '开会', kind: 'clock' },
    { text: '中午 1 点开会', now: at(2026, 11, 26, 12, 0), dueAt: at(2026, 11, 26, 13, 0), title: '开会', kind: 'clock' },
    { text: '晚上 1 点提醒我吃药', now: at(2026, 11, 26, 23, 0), dueAt: at(2026, 11, 27, 1, 0), title: '吃药', kind: 'clock' },
    { text: '今晚 1 点提醒我吃药', now: at(2026, 11, 26, 23, 0), dueAt: at(2026, 11, 27, 1, 0), title: '吃药', kind: 'clock' },
    { text: '晚上 12 点提醒我睡觉', now: at(2026, 11, 26, 23, 0), dueAt: at(2026, 11, 27, 0, 0), title: '睡觉', kind: 'clock' },
    { text: '今晚 12 点提醒我睡觉', now: at(2026, 11, 26, 23, 0), dueAt: at(2026, 11, 27, 0, 0), title: '睡觉', kind: 'clock' },
    { text: '明天凌晨 1 点提醒我吃药', now: at(2026, 11, 26, 23, 0), dueAt: at(2026, 11, 27, 1, 0), title: '吃药', kind: 'clock' },
    { text: '凌晨 12 点提醒我', now: at(2026, 11, 26, 23, 0), dueAt: at(2026, 11, 27, 0, 0), title: '提醒', kind: 'clock' },
    { text: '凌晨 1 点开会', now: at(2026, 11, 26, 0, 30), dueAt: at(2026, 11, 26, 1, 0), title: '开会', kind: 'clock' },
    { text: '两点开会', now: at(2026, 11, 26, 13, 0), dueAt: at(2026, 11, 26, 14, 0), title: '开会', kind: 'clock' },
    { text: '两点开会', dueAt: at(2026, 11, 27, 2, 0), title: '开会', kind: 'clock' },
    { text: '二十点开会', dueAt: at(2026, 11, 26, 20, 0), title: '开会', kind: 'clock' },
    { text: '0 点开会', dueAt: at(2026, 11, 27, 0, 0), title: '开会', kind: 'clock' },
    { text: '十点十五分开会', now: at(2026, 11, 26, 9, 0), dueAt: at(2026, 11, 26, 10, 15), title: '开会', kind: 'clock' },
    { text: '今天 15 点开会', dueAt: at(2026, 11, 26, 15, 0), title: '开会', kind: 'clock' },
    { text: '明天 3 点开会', dueAt: at(2026, 11, 27, 3, 0), title: '开会', kind: 'clock' },
    { text: '明天 13 点开会', dueAt: at(2026, 11, 27, 13, 0), title: '开会', kind: 'clock' },
    { text: '明天下午 3 点开会', now: at(2026, 11, 26, 16, 0), dueAt: at(2026, 11, 27, 15, 0), title: '开会', kind: 'clock' },
    { text: '上午 12 点开会', now: at(2026, 11, 26, 11, 0), dueAt: at(2026, 11, 26, 12, 0), title: '开会', kind: 'clock' },
    { text: '下午 12 点开会', now: at(2026, 11, 26, 11, 0), dueAt: at(2026, 11, 26, 12, 0), title: '开会', kind: 'clock' },
    { text: '中午 12 点开会', now: at(2026, 11, 26, 11, 0), dueAt: at(2026, 11, 26, 12, 0), title: '开会', kind: 'clock' },
    { text: '12 月 27 日 9 点开会', dueAt: at(2026, 11, 27, 9, 0), title: '开会', kind: 'clock' },
    { text: '27 号 9 点开会', dueAt: at(2026, 11, 27, 9, 0), title: '开会', kind: 'clock' },
    { text: '12 月 26 日 15 点开会', dueAt: at(2026, 11, 26, 15, 0), title: '开会', kind: 'clock' },
    { text: '1 月 1 日 9 点开会', now: at(2026, 11, 31, 10, 0), dueAt: at(2027, 0, 1, 9, 0), title: '开会', kind: 'clock' },
    {
      text: '明天 0 点 20 分提醒我',
      now: at(2026, 11, 31, 23, 30),
      dueAt: at(2027, 0, 1, 0, 20),
      title: '提醒',
      kind: 'clock'
    },
    { text: '一点提醒我开会', now: at(2026, 11, 26, 0, 30), dueAt: at(2026, 11, 26, 1, 0), title: '开会', kind: 'clock' },
    { text: '提醒我一点开会', now: at(2026, 11, 26, 0, 30), dueAt: at(2026, 11, 26, 1, 0), title: '开会', kind: 'clock' },
    { text: '我一点开会', now: at(2026, 11, 26, 0, 30), dueAt: at(2026, 11, 26, 1, 0), title: '我开会', kind: 'clock' }
  ]
  it.each(cases)('$text', (c) => expectOk(c))

  it('rejects past, out-of-horizon, and invalid explicit clock times without falling back to a default', () => {
    expectErr('今晚 8 点吃药', 'past', at(2026, 11, 26, 21, 0))
    expectErr('今天下午 3 点开会', 'past', at(2026, 11, 26, 16, 0))
    expectErr('今天 0 点吃药', 'past')
    expectErr('12 月 26 日 13 点开会', 'past')
    expectErr('12 月 27 日 15 点开会', 'too_far')
    expectErr('明天下午 3 点开会', 'too_far', NOW)
    expectErr('明天 15 点开会', 'too_far', NOW)
    expectErr('明天凌晨 1 点开会', 'too_far', at(2026, 11, 26, 0, 30))
    expectErr('31 号 9 点开会', 'too_far')
    expectErr('2 月 29 日 9 点开会', 'invalid_time')
    expectErr('2 月 30 日 9 点开会', 'invalid_time')
    expectErr('13 月 1 日 9 点开会', 'invalid_time')
    expectErr('25:00 开会', 'invalid_time')
    expectErr('10:75 开会', 'invalid_time')
    expectErr('123:45 开会', 'invalid_time')
  })

  it('keeps 24-hour rule strict at the boundary with seconds', () => {
    const now = at(2026, 11, 26, 14, 0, 0, 0)
    const exactly = parseReminderInput('1440 分钟后', now)
    expect(exactly.ok).toBe(true)
    if (exactly.ok) expect(exactly.dueAt - now).toBe(HORIZON_MS)
  })
})

describe('parseReminderInput — default 10 minutes and title cleanup', () => {
  const cases: OkCase[] = [
    { text: '交周报', dueAt: NOW + 10 * MIN, title: '交周报', kind: 'default', source: 'default' },
    { text: '提醒我买牛奶', dueAt: NOW + 10 * MIN, title: '买牛奶', kind: 'default', source: 'default' },
    { text: '记得买牛奶', dueAt: NOW + 10 * MIN, title: '买牛奶', kind: 'default', source: 'default' },
    { text: '请提醒我买牛奶', dueAt: NOW + 10 * MIN, title: '买牛奶', kind: 'default', source: 'default' },
    { text: '麻烦帮我带杯咖啡', dueAt: NOW + 10 * MIN, title: '带杯咖啡', kind: 'default', source: 'default' },
    { text: '帮我关火', dueAt: NOW + 10 * MIN, title: '关火', kind: 'default', source: 'default' },
    { text: '提醒我', dueAt: NOW + 10 * MIN, title: '计时结束', kind: 'default', source: 'default' },
    { text: '快一点完成', dueAt: NOW + 10 * MIN, title: '快一点完成', kind: 'default', source: 'default' },
    { text: '早一点交周报', dueAt: NOW + 10 * MIN, title: '早一点交周报', kind: 'default', source: 'default' },
    { text: '晚一点提醒我', dueAt: NOW + 10 * MIN, title: '晚一点', kind: 'default', source: 'default' },
    { text: '记得买牛奶', now: at(2026, 11, 26, 23, 55), dueAt: at(2026, 11, 27, 0, 5), title: '买牛奶', kind: 'default', source: 'default' },
    { text: '请假', dueAt: NOW + 10 * MIN, title: '请假', kind: 'default', source: 'default' },
    { text: '处理麻烦', dueAt: NOW + 10 * MIN, title: '处理麻烦', kind: 'default', source: 'default' }
  ]
  it.each(cases)('$text', (c) => expectOk(c))

  it('returns empty for blank or punctuation-only input', () => {
    expectErr('', 'empty')
    expectErr('   ', 'empty')
    expectErr('，。！？', 'empty')
    expectErr('　  ', 'empty')
  })

  it('uses the supplied fallback duration only when no explicit time is present', () => {
    const custom = parseReminderInput('交周报', NOW, { defaultDurationMs: 25 * MIN })
    expect(custom.ok).toBe(true)
    if (custom.ok) {
      expect(custom.dueAt).toBe(NOW + 25 * MIN)
      expect(custom.title).toBe('交周报')
      expect(custom.timeKind).toBe('default')
      expect(custom.timeSource).toBe('default')
    }

    const explicit = parseReminderInput('20 分钟后关火', NOW, { defaultDurationMs: 25 * MIN })
    expect(explicit.ok).toBe(true)
    if (explicit.ok) {
      expect(explicit.dueAt).toBe(NOW + 20 * MIN)
      expect(explicit.title).toBe('关火')
      expect(explicit.timeKind).toBe('duration')
      expect(explicit.timeSource).toBe('explicit')
    }

    // Out-of-range fallback values fall back to the built-in 10 minutes.
    const low = parseReminderInput('交周报', NOW, { defaultDurationMs: 1000 })
    expect(low.ok).toBe(true)
    if (low.ok) expect(low.dueAt).toBe(NOW + 10 * MIN)
    const high = parseReminderInput('交周报', NOW, { defaultDurationMs: 24 * 60 * MIN + 1 })
    expect(high.ok).toBe(true)
    if (high.ok) expect(high.dueAt).toBe(NOW + 10 * MIN)
    const max = parseReminderInput('交周报', NOW, { defaultDurationMs: 24 * 60 * MIN })
    expect(max.ok).toBe(true)
    if (max.ok) expect(max.dueAt).toBe(NOW + 24 * 60 * MIN)
  })

  it('never defaults unsupported/incomplete expressions', () => {
    expectErr('下周一 9 点开会', 'unsupported_time')
    expectErr('周三 9 点开会', 'unsupported_time')
    expectErr('星期三 9 点开会', 'unsupported_time')
    expectErr('下个月 3 号 9 点开会', 'unsupported_time')
    expectErr('明年 1 月 1 日 9 点开会', 'unsupported_time')
    expectErr('3 周后 9 点开会', 'unsupported_time')
    expectErr('月底交报告', 'unsupported_time')
    expectErr('月末交报告', 'unsupported_time')
    expectErr('周末去爬山', 'unsupported_time')
    expectErr('后天 9 点开会', 'too_far')
    expectErr('后天开会', 'too_far')
    expectErr('大后天开会', 'too_far')
    expectErr('明早提醒我交周报', 'incomplete_time')
    expectErr('明天', 'incomplete_time')
    expectErr('今天下午', 'incomplete_time')
    expectErr('今晚', 'incomplete_time')
    expectErr('12 月 27 日交周报', 'incomplete_time')
    expectErr('27 号交周报', 'incomplete_time')
    expectErr('明天会更好', 'incomplete_time')
    expectErr('2 月 30 日交周报', 'invalid_time')
    expectErr('13 月 40 日交周报', 'invalid_time')
  })

  it('preserves titles that merely contain time-ish words when no clock exists', () => {
    expectOk({ text: '月度总结', dueAt: NOW + 10 * MIN, title: '月度总结', kind: 'default' })
    expectOk({ text: '交周报', dueAt: NOW + 10 * MIN, title: '交周报', kind: 'default' })
  })
})

describe('parseReminderInput — input and title limits', () => {
  it('rejects input longer than 120 code points', () => {
    expectErr('a'.repeat(121), 'input_too_long')
  })

  it('accepts 120 code points and title exactly 60 code points', () => {
    const input = '20分钟后' + 'a'.repeat(60)
    expect([...input].length).toBe(65)
    expectOk({ text: input, dueAt: NOW + 20 * MIN, title: 'a'.repeat(60), kind: 'duration' })
  })

  it('rejects title longer than 60 code points even when input is within 120', () => {
    expectErr('20分钟后' + 'a'.repeat(61), 'title_too_long')
    expectErr('20分钟后' + '😀'.repeat(61), 'title_too_long')
  })

  it('counts emoji as one code point in title limit', () => {
    expectOk({ text: '20分钟后' + '😀'.repeat(60), dueAt: NOW + 20 * MIN, title: '😀'.repeat(60), kind: 'duration' })
  })
})

describe('parseReminderInput — edge semantics', () => {
  it('schedules bare 3 点 at 17:00 to next day 03:00', () => {
    expectOk({ text: '3 点开会', now: at(2026, 11, 26, 17, 0), dueAt: at(2026, 11, 27, 3, 0), title: '开会', kind: 'clock' })
  })

  it('rejects tomorrow evening when it exceeds the 24h horizon', () => {
    expectErr('明晚 8 点开会', 'too_far', NOW)
  })

  it('accepts tomorrow evening just inside the 24h horizon', () => {
    expectOk({ text: '明晚 8 点开会', now: at(2026, 11, 26, 20, 1), dueAt: at(2026, 11, 27, 20, 0), title: '开会', kind: 'clock' })
  })

  it('accepts tomorrow evening when within horizon', () => {
    expectOk({ text: '明晚 8 点开会', now: at(2026, 11, 26, 21, 0), dueAt: at(2026, 11, 27, 20, 0), title: '开会', kind: 'clock' })
  })

  it('keeps the title words 下周/月底 when an explicit valid time exists', () => {
    expectOk({ text: '30 分钟后 整理下周会议材料', dueAt: NOW + 30 * MIN, title: '整理下周会议材料', kind: 'duration' })
    expectOk({ text: '20 分钟后 准备月底报告', dueAt: NOW + 20 * MIN, title: '准备月底报告', kind: 'duration' })
  })
})
