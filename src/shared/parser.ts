import {
  DEFAULT_DURATION_MS,
  DEFAULT_TITLE_CLOCK,
  DEFAULT_TITLE_TIMED,
  HORIZON_MS,
  MAX_INPUT_CODE_POINTS,
  MAX_TITLE_CODE_POINTS
} from './constants'
import type { ParseResult, ParserErrorCode } from './types'
import { codePointLength } from './time'

export const PARSER_MESSAGES: Record<ParserErrorCode, string> = {
  empty: '请输入提醒内容。',
  incomplete_time: '要写明几点，比如「明早 8 点」。',
  unsupported_time: '只支持 24 小时内的具体时间，比如「明天 9 点」或「20 分钟后」。',
  too_far: 'DayCue 只记 24 小时内的事，这个提醒太远了。',
  past: '这个时间已经过去了，换一个 24 小时内的未来时间吧。',
  invalid_time: '这个时间看起来不太对，换一个具体时间试试。',
  input_too_long: '提醒内容最多 120 个字符，请缩短一些。',
  title_too_long: '提醒标题最多 60 个字符，请缩短一些。'
}

function fail(code: ParserErrorCode): ParseResult {
  return { ok: false, code, message: PARSER_MESSAGES[code] }
}

function normalizeInput(raw: string): string {
  let out = ''
  for (const ch of raw) {
    const cp = ch.codePointAt(0) ?? 0
    if (cp >= 0xff10 && cp <= 0xff19) out += String.fromCharCode(cp - 0xfee0)
    else if (cp === 0xff1a) out += ':'
    else if (cp === 0xff0e) out += '.'
    else out += ch
  }
  return out.replace(/\u3000/g, ' ').replace(/[ \t]+/g, ' ').trim()
}

function stripEdgePunctuation(value: string): string {
  return value.replace(/^[\s，,。.！!？?：:；;、~～\-—…]+/u, '').replace(/[\s，,。.！!？?：:；;、~～\-—…]+$/u, '')
}

const PUNCT_ONLY_RE = /^[\s\p{P}]*$/u
const CN_DIGITS: Record<string, number> = {
  '零': 0,
  '〇': 0,
  '○': 0,
  '一': 1,
  '二': 2,
  '两': 2,
  '三': 3,
  '四': 4,
  '五': 5,
  '六': 6,
  '七': 7,
  '八': 8,
  '九': 9
}

function parseNumberToken(token: string): number | null {
  if (!token) return null
  if (token === '半') return 0.5
  if (/^\d+(?:\.\d+)?$/.test(token)) return Number(token)
  if (!/^[零〇○一二两三四五六七八九十百千]+$/.test(token)) return null
  let total = 0
  let section = 0
  let number = 0
  let hasAny = false
  for (const ch of token) {
    if (ch in CN_DIGITS) {
      number = CN_DIGITS[ch] ?? 0
      hasAny = true
    } else if (ch === '十') {
      section += (number === 0 ? 1 : number) * 10
      number = 0
      hasAny = true
    } else if (ch === '百') {
      section += (number === 0 ? 1 : number) * 100
      number = 0
      hasAny = true
    } else if (ch === '千') {
      section += (number === 0 ? 1 : number) * 1000
      number = 0
      hasAny = true
    } else {
      return null
    }
  }
  if (!hasAny) return null
  return section + number + total
}

// ---------------------------------------------------------------------------
// Relative durations
// ---------------------------------------------------------------------------

const NUM = '(?:\\d+(?:\\.\\d+)?|[零〇○一二两三四五六七八九十百千]+)'
const H_EXPR =
  '(?:(?:' + NUM + '\\s*个?\\s*半?|半\\s*个?)\\s*(?:小时|钟头)|(?:' + NUM + ')\\s*(?:小时|钟头)\\s*半)'
const M_EXPR = '(?:(?:' + NUM + '|半)\\s*分钟?)'
const S_EXPR = '(?:(?:' + NUM + '|半)\\s*秒钟?)'
const DAY_HALF_EXPR = '(?:' + NUM + '\\s*天\\s*半)'
const DAY_EXPR = '(?:(?:' + NUM + '|半)\\s*天)'
const DUR_EXPR =
  '(?:一刻钟|三刻钟|' +
  DAY_HALF_EXPR +
  '|' +
  DAY_EXPR +
  '|' +
  H_EXPR +
  '(?:\\s*' +
  M_EXPR +
  ')?(?:\\s*' +
  S_EXPR +
  ')?|' +
  M_EXPR +
  '(?:\\s*' +
  S_EXPR +
  ')?|' +
  S_EXPR +
  ')'
const DURATION_RE = new RegExp('(' + DUR_EXPR + ')\\s*(?:之后|以后|后|之内|以内|内)', 'g')

const HOUR_PART_RE = new RegExp(
  '^(?:(?<h3>' +
    NUM +
    ')\\s*(?:小时|钟头)\\s*(?<half3>半)|(?<half2>半)\\s*个?\\s*(?:小时|钟头)|(?<h1>' +
    NUM +
    ')\\s*个?\\s*(?<half1>半)?\\s*(?:小时|钟头))'
)
const MIN_PART_RE = new RegExp('^\\s*(?:(?<m1>' + NUM + ')\\s*分钟?|(?<half>半)\\s*分钟?)')
const SEC_PART_RE = new RegExp('^\\s*(?:(?<s1>' + NUM + ')\\s*秒钟?|(?<half>半)\\s*秒钟?)')
const DAY_HALF_RE = new RegExp('^(' + NUM + ')\\s*天\\s*半$')
const DAY_RE = new RegExp('^(' + NUM + '|半)\\s*天$')

function parseDurationExpression(raw: string): number | null {
  const s = raw.trim()
  if (s === '一刻钟') return 15 * 60_000
  if (s === '三刻钟') return 45 * 60_000
  const dh = s.match(DAY_HALF_RE)
  if (dh?.[1]) {
    const n = parseNumberToken(dh[1])
    return n === null ? null : (n + 0.5) * 86_400_000
  }
  const dd = s.match(DAY_RE)
  if (dd?.[1]) {
    const n = parseNumberToken(dd[1])
    return n === null ? null : n * 86_400_000
  }

  let rest = s
  let totalMs = 0
  let matchedAny = false

  const hm = rest.match(HOUR_PART_RE)
  if (hm?.groups) {
    matchedAny = true
    let hours: number | null
    if (hm.groups['h3'] !== undefined) {
      const n = parseNumberToken(hm.groups['h3'])
      hours = n === null ? null : n + (hm.groups['half3'] ? 0.5 : 0)
    } else if (hm.groups['half2'] !== undefined) {
      hours = 0.5
    } else {
      const n = parseNumberToken(hm.groups['h1'] ?? '')
      hours = n === null ? null : n + (hm.groups['half1'] ? 0.5 : 0)
    }
    if (hours === null) return null
    totalMs += hours * 3_600_000
    rest = rest.slice(hm[0].length)
  }

  const mm = rest.match(MIN_PART_RE)
  if (mm?.groups) {
    matchedAny = true
    const minutes = mm.groups['m1'] !== undefined ? parseNumberToken(mm.groups['m1']) : 0.5
    if (minutes === null) return null
    totalMs += minutes * 60_000
    rest = rest.slice(mm[0].length)
  }

  const sm = rest.match(SEC_PART_RE)
  if (sm?.groups) {
    matchedAny = true
    const seconds = sm.groups['s1'] !== undefined ? parseNumberToken(sm.groups['s1']) : 0.5
    if (seconds === null) return null
    totalMs += seconds * 1000
    rest = rest.slice(sm[0].length)
  }

  if (!matchedAny || rest.trim() !== '') return null
  return totalMs
}

// ---------------------------------------------------------------------------
// Clock times
// ---------------------------------------------------------------------------

const NUM_HOUR = '(?:\\d{1,2}|[零〇○一二两三四五六七八九十]{1,3})'
const NUM_MIN = '(?:\\d{1,2}|[零〇○一二两三四五六七八九十]{1,3})'
const CLOCK_CORE =
  '(?:(?<cHour>\\d{1,2}):(?<cMin>\\d{1,2})(?!\\d)|(?<dHour>' +
  NUM_HOUR +
  ')\\s*[点时](?:\\s*(?<dSpecial>半|一刻|三刻|整)|\\s*(?<dMin>' +
  NUM_MIN +
  ')(?!\\d)\\s*分?)?)'
const CLOCK_RE = new RegExp('(?<!\\d)(?:' + CLOCK_CORE + ')', 'g')

type Period = '凌晨' | '清晨' | '早上' | '早晨' | '上午' | '中午' | '下午' | '傍晚' | '晚上' | '夜里' | '夜间'
type PeriodGroup = 'early' | 'morning' | 'noon' | 'afternoon' | 'evening'
const PERIOD_WORDS = '凌晨|清晨|早上|早晨|上午|中午|下午|傍晚|晚上|夜里|夜间'
const PERIOD_RE = new RegExp('(' + PERIOD_WORDS + ')$')
const COMBINED_DATE_RE = /(今晚上|明晚上|今晚|今早|明早|明晚)$/
const PLAIN_DATE_RE = /(今天|今日|明天|明日)$/
const MONTH_DAY_RE = /(?:(今年)\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]$/
const DAY_OF_MONTH_RE = /(\d{1,2})\s*[日号]$/

type DateInfo =
  | { kind: 'today' | 'tomorrow' }
  | { kind: 'monthDay'; month: number; day: number }
  | { kind: 'dayOfMonth'; day: number }

type PrefixAnalysis =
  | { kind: 'longTerm'; error: 'unsupported_time' | 'too_far' }
  | { kind: 'ok'; date: DateInfo | null; period: Period | null; consumedLength: number; work: string }

const LONG_TERM_PREFIX: Array<{ re: RegExp; error: 'unsupported_time' | 'too_far' }> = [
  { re: /大?后天$/, error: 'too_far' },
  { re: /(?:下下|下)个?月(?:\s*\d{1,2}\s*[日号])?$/, error: 'unsupported_time' },
  { re: /(?:下下|下|上上|上|本|这)个?周[一二三四五六日天]?$/, error: 'unsupported_time' },
  { re: /周[一二三四五六日天]$/, error: 'unsupported_time' },
  { re: /(?:下下|下|上上|上|本|这)?个?(?:星期|礼拜)[一二三四五六日天]?$/, error: 'unsupported_time' },
  { re: /(?:明年|后年|大后年)(?:\s*\d{1,2}\s*月(?:\s*\d{1,2}\s*[日号])?)?$/, error: 'unsupported_time' },
  { re: /上(?:个)?月(?:\s*\d{1,2}\s*[日号])?$/, error: 'unsupported_time' },
  { re: /(?:月底|月末|周末|年初|年底|年末)$/, error: 'unsupported_time' },
  { re: /\d+\s*(?:周|星期|礼拜|个月|年)\s*(?:之后|以后|后|之内|以内|内)?$/, error: 'unsupported_time' }
]

function periodGroup(period: Period): PeriodGroup {
  if (period === '凌晨') return 'early'
  if (period === '清晨' || period === '早上' || period === '早晨' || period === '上午') return 'morning'
  if (period === '中午') return 'noon'
  if (period === '下午' || period === '傍晚') return 'afternoon'
  return 'evening'
}

function classifyCombinedDate(word: string): { date: DateInfo; period: Period } {
  switch (word) {
    case '今晚':
    case '今晚上':
      return { date: { kind: 'today' }, period: '晚上' }
    case '今早':
      return { date: { kind: 'today' }, period: '早上' }
    case '明早':
      return { date: { kind: 'tomorrow' }, period: '早上' }
    default:
      return { date: { kind: 'tomorrow' }, period: '晚上' }
  }
}

function analyzePrefix(prefixRaw: string): PrefixAnalysis {
  const before = prefixRaw.replace(/\s+$/u, '')
  for (const p of LONG_TERM_PREFIX) {
    if (p.re.test(before)) return { kind: 'longTerm', error: p.error }
  }

  let work = before
  let date: DateInfo | null = null
  let period: Period | null = null

  const combined = work.match(COMBINED_DATE_RE)
  if (combined?.[1]) {
    const info = classifyCombinedDate(combined[1])
    date = info.date
    period = info.period
    work = work.slice(0, -combined[0].length).trimEnd()
  } else {
    const pm = work.match(PERIOD_RE)
    if (pm?.[1]) {
      period = pm[1] as Period
      work = work.slice(0, -pm[0].length).trimEnd()
    }
    const dm = work.match(PLAIN_DATE_RE)
    if (dm?.[1]) {
      date = { kind: dm[1].startsWith('明') ? 'tomorrow' : 'today' }
      work = work.slice(0, -dm[0].length).trimEnd()
    }
  }

  if (!date) {
    const md = work.match(MONTH_DAY_RE)
    if (md?.[2] && md[3]) {
      date = { kind: 'monthDay', month: Number(md[2]), day: Number(md[3]) }
      work = work.slice(0, -md[0].length).trimEnd()
    } else {
      const dd = work.match(DAY_OF_MONTH_RE)
      if (dd?.[1]) {
        date = { kind: 'dayOfMonth', day: Number(dd[1]) }
        work = work.slice(0, -dd[0].length).trimEnd()
      }
    }
  }

  return { kind: 'ok', date, period, consumedLength: prefixRaw.length - work.length, work }
}

const ADVERB_ALLOWED_PREFIXES = [
  '提醒我一下',
  '提醒一下我',
  '提醒我',
  '叫我一下',
  '叫我',
  '到时候',
  '请',
  '麻烦',
  '帮我',
  '帮忙',
  '记得',
  '别忘了',
  '别忘记',
  '我要',
  '我得',
  '我需要',
  '我该',
  '今天',
  '今日',
  '明天',
  '明日',
  '今晚',
  '今早',
  '明早',
  '明晚',
  '凌晨',
  '清晨',
  '早上',
  '早晨',
  '上午',
  '中午',
  '下午',
  '傍晚',
  '晚上',
  '夜里',
  '夜间',
  '我',
  '要',
  '在',
  '该'
].sort((a, b) => b.length - a.length)

function isAdverbYiDian(before: string): boolean {
  const prefix = before.replace(/\s+$/u, '')
  if (prefix === '') return false
  return !ADVERB_ALLOWED_PREFIXES.some((word) => prefix.endsWith(word))
}

function daysInMonth(year: number, month1: number): number {
  return new Date(year, month1, 0).getDate()
}

function localDayIndexFromParts(year: number, month1: number, day: number): number {
  return Math.floor(Date.UTC(year, month1 - 1, day) / 86_400_000)
}

function makeLocal(
  year: number,
  month1: number,
  day: number,
  hour: number,
  minute: number
): Date | null {
  const d = new Date(year, month1 - 1, day, hour, minute, 0, 0)
  if (d.getFullYear() !== year || d.getMonth() !== month1 - 1 || d.getDate() !== day) return null
  return d
}

type ResolveResult = { ok: true; dueAt: number } | { ok: false; code: ParserErrorCode }

function resolveTime(
  hourRaw: number,
  minute: number,
  date: DateInfo | null,
  period: Period | null,
  nowMs: number
): ResolveResult {
  const now = new Date(nowMs)
  const y = now.getFullYear()
  const m = now.getMonth() + 1
  const d = now.getDate()
  const todayIdx = localDayIndexFromParts(y, m, d)

  if (hourRaw < 0 || hourRaw > 23 || minute < 0 || minute > 59) return { ok: false, code: 'invalid_time' }

  // Explicit calendar dates (M 月 D 日 / D 号).
  if (date && (date.kind === 'monthDay' || date.kind === 'dayOfMonth')) {
    if (date.kind === 'monthDay') {
      const { month, day } = date
      if (month < 1 || month > 12 || day < 1 || day > 31) return { ok: false, code: 'invalid_time' }
      let cand = makeLocal(y, month, day, hourRaw, minute)
      if (!cand) return { ok: false, code: 'invalid_time' }
      if (localDayIndexFromParts(cand.getFullYear(), cand.getMonth() + 1, cand.getDate()) < todayIdx) {
        cand = makeLocal(y + 1, month, day, hourRaw, minute)
        if (!cand) return { ok: false, code: 'invalid_time' }
        return cand.getTime() - nowMs > HORIZON_MS ? { ok: false, code: 'too_far' } : { ok: true, dueAt: cand.getTime() }
      }
      const t = cand.getTime()
      if (t <= nowMs) return { ok: false, code: 'past' }
      if (t - nowMs > HORIZON_MS) return { ok: false, code: 'too_far' }
      return { ok: true, dueAt: t }
    }
    const { day } = date
    if (day < 1 || day > 31) return { ok: false, code: 'invalid_time' }
    if (day > daysInMonth(y, m)) return { ok: false, code: 'invalid_time' }
    let cand = makeLocal(y, m, day, hourRaw, minute)
    if (!cand) return { ok: false, code: 'invalid_time' }
    if (cand.getTime() <= nowMs) {
      const ny = m === 12 ? y + 1 : y
      const nm = m === 12 ? 1 : m + 1
      if (day > daysInMonth(ny, nm)) return { ok: false, code: 'too_far' }
      cand = makeLocal(ny, nm, day, hourRaw, minute)
      if (!cand) return { ok: false, code: 'invalid_time' }
      if (cand.getTime() <= nowMs) return { ok: false, code: 'past' }
    }
    if (cand.getTime() - nowMs > HORIZON_MS) return { ok: false, code: 'too_far' }
    return { ok: true, dueAt: cand.getTime() }
  }

  // Apply period semantics.
  let mappedHour = hourRaw
  let nextDayShift = false
  if (period) {
    const group = periodGroup(period)
    if (group === 'evening') {
      if (hourRaw >= 1 && hourRaw <= 5) {
        mappedHour = hourRaw
        nextDayShift = true
      } else if (hourRaw === 12) {
        mappedHour = 0
        nextDayShift = true
      } else if (hourRaw >= 6 && hourRaw <= 11) {
        mappedHour = hourRaw + 12
      }
    } else if (group === 'afternoon') {
      if (hourRaw >= 1 && hourRaw <= 11) mappedHour = hourRaw + 12
    } else if (group === 'noon') {
      if (hourRaw >= 1 && hourRaw <= 5) mappedHour = hourRaw + 12
    } else if (group === 'early') {
      if (hourRaw === 12) mappedHour = 0
    }
    // morning: hour stays as provided (12 = noon)
  }

  const build = (offsetDays: number): Date => new Date(y, m - 1, d + offsetDays, mappedHour, minute, 0, 0)

  const explicitDate = date && (date.kind === 'today' || date.kind === 'tomorrow') ? date : null
  if (explicitDate) {
    const offset = (explicitDate.kind === 'tomorrow' ? 1 : 0) + (nextDayShift ? 1 : 0)
    const target = build(offset).getTime()
    if (target <= nowMs) return { ok: false, code: 'past' }
    if (target - nowMs > HORIZON_MS) return { ok: false, code: 'too_far' }
    return { ok: true, dueAt: target }
  }

  if (period) {
    const baseOffset = nextDayShift ? 1 : 0
    let target = build(baseOffset).getTime()
    if (target <= nowMs) target = build(baseOffset + 1).getTime()
    if (target - nowMs > HORIZON_MS) return { ok: false, code: 'too_far' }
    return { ok: true, dueAt: target }
  }

  // No period and no date.
  if (hourRaw >= 1 && hourRaw <= 11) {
    const candidates = [
      build(0).getTime(),
      new Date(y, m - 1, d, hourRaw + 12, minute, 0, 0).getTime(),
      new Date(y, m - 1, d + 1, hourRaw, minute, 0, 0).getTime(),
      new Date(y, m - 1, d + 1, hourRaw + 12, minute, 0, 0).getTime()
    ].filter((t) => t > nowMs)
    const target = Math.min(...candidates)
    if (!Number.isFinite(target)) return { ok: false, code: 'too_far' }
    if (target - nowMs > HORIZON_MS) return { ok: false, code: 'too_far' }
    return { ok: true, dueAt: target }
  }
  if (hourRaw === 12) {
    const candidates = [
      new Date(y, m - 1, d, 12, minute, 0, 0).getTime(),
      new Date(y, m - 1, d + 1, 0, minute, 0, 0).getTime(),
      new Date(y, m - 1, d + 1, 12, minute, 0, 0).getTime()
    ].filter((t) => t > nowMs)
    const target = Math.min(...candidates)
    if (!Number.isFinite(target)) return { ok: false, code: 'too_far' }
    if (target - nowMs > HORIZON_MS) return { ok: false, code: 'too_far' }
    return { ok: true, dueAt: target }
  }
  // hour 0 or 13-23: next occurrence of this clock time.
  const today = build(0).getTime()
  const target = today > nowMs ? today : build(1).getTime()
  if (target - nowMs > HORIZON_MS) return { ok: false, code: 'too_far' }
  return { ok: true, dueAt: target }
}

// ---------------------------------------------------------------------------
// Title cleanup
// ---------------------------------------------------------------------------

const DIRECT_PREFIX_FILLERS = [
  '提醒我一下',
  '提醒一下我',
  '提醒我',
  '叫我一下',
  '叫我',
  '让我',
  '记得',
  '别忘了',
  '别忘记',
  '到时候',
  '我要',
  '我得',
  '我需要',
  '我该',
  '帮忙',
  '帮我',
  '该'
]
const POLITE_PREFIX_FILLERS = ['麻烦', '请']
const SUFFIX_FILLERS = [
  '提醒我一下',
  '提醒一下我',
  '提醒我',
  '叫我一下',
  '叫我',
  '让我',
  '记得',
  '别忘了',
  '别忘记',
  '到时候'
]

function startsWithDirectFiller(text: string): boolean {
  return DIRECT_PREFIX_FILLERS.some((word) => text.startsWith(word))
}

export function cleanTitle(rawLeftover: string, defaultTitle: string): string {
  // Removing a time phrase can leave a space between Chinese words
  // ("我 10 分钟后要开会" -> "我 要开会"); join CJK-CJK gaps for natural titles.
  let s = rawLeftover.replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1').replace(/\s+/g, ' ')
  for (let i = 0; i < 24; i += 1) {
    const before = s
    s = s.trim()
    s = stripEdgePunctuation(s)
    // Polite prefixes are only stripped when another filler/reminder phrase follows,
    // so titles such as "请假" / "请客" / "麻烦来了" are preserved.
    for (const polite of POLITE_PREFIX_FILLERS) {
      if (s.startsWith(polite)) {
        const rest = s.slice(polite.length).trimStart()
        if (startsWithDirectFiller(rest)) s = rest
      }
    }
    for (const filler of DIRECT_PREFIX_FILLERS) {
      if (s.startsWith(filler)) {
        s = s.slice(filler.length)
        break
      }
    }
    for (const filler of SUFFIX_FILLERS) {
      if (s.endsWith(filler)) {
        s = s.slice(0, -filler.length)
        break
      }
    }
    s = stripEdgePunctuation(s.trim())
    if (s === before) break
  }
  return s.length > 0 ? s : defaultTitle
}

// ---------------------------------------------------------------------------
// Marker scan (no valid explicit time was parsed)
// ---------------------------------------------------------------------------

const LONG_TERM_ANY_RE =
  /(?:下下|下|上上|上|本|这)个?(?:周|星期|礼拜)|(?:周|星期|礼拜)[一二三四五六日天]|下(?:个)?月|上(?:个)?月|明年|后年|大后年|月底|月末|周末|年初|年底|年末|\d+\s*(?:周|星期|礼拜|个月|年)\s*(?:之后|以后|后|之内|以内|内)?/
const INCOMPLETE_ANY_RE =
  /今天|今日|明天|明日|今晚|今早|明早|明晚|凌晨|清晨|早上|早晨|上午|中午|下午|傍晚|晚上|夜里|夜间/
const MONTH_DAY_ANY_RE = /(?:今年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/
const DAY_ONLY_ANY_RE = /(\d{1,2})\s*[日号]/
const MALFORMED_COLON_RE = /\d+\s*:\s*\d+/

function scanMarkers(norm: string, nowMs: number): { ok: false; code: ParserErrorCode } | { ok: true } {
  if (/大?后天/.test(norm)) return { ok: false, code: 'too_far' }
  if (LONG_TERM_ANY_RE.test(norm)) return { ok: false, code: 'unsupported_time' }

  const now = new Date(nowMs)
  const md = norm.match(MONTH_DAY_ANY_RE)
  if (md?.[1] && md[2]) {
    const month = Number(md[1])
    const day = Number(md[2])
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth(now.getFullYear(), month)) {
      return { ok: false, code: 'invalid_time' }
    }
  } else {
    const dd = norm.match(DAY_ONLY_ANY_RE)
    if (dd?.[1]) {
      const day = Number(dd[1])
      if (day < 1 || day > 31) return { ok: false, code: 'invalid_time' }
    }
  }
  if (MALFORMED_COLON_RE.test(norm)) return { ok: false, code: 'invalid_time' }
  if (INCOMPLETE_ANY_RE.test(norm) || MONTH_DAY_ANY_RE.test(norm) || DAY_ONLY_ANY_RE.test(norm)) {
    return { ok: false, code: 'incomplete_time' }
  }
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Public parser
// ---------------------------------------------------------------------------

export interface ParseReminderOptions {
  /** Fallback delay when the text has no explicit time (from the duration slider). */
  defaultDurationMs?: number
}

function resolveFallbackDuration(defaultDurationMs: number | undefined): number {
  if (
    typeof defaultDurationMs === 'number' &&
    Number.isFinite(defaultDurationMs) &&
    defaultDurationMs >= 60_000 &&
    defaultDurationMs <= HORIZON_MS
  ) {
    return Math.round(defaultDurationMs)
  }
  return DEFAULT_DURATION_MS
}

export function parseReminderInput(rawText: string, nowMs: number, options?: ParseReminderOptions): ParseResult {
  const norm = normalizeInput(rawText ?? '')
  if (PUNCT_ONLY_RE.test(norm)) return fail('empty')
  if (codePointLength(norm) > MAX_INPUT_CODE_POINTS) return fail('input_too_long')

  // 1. Relative duration (including day units) takes priority.
  DURATION_RE.lastIndex = 0
  const dm = DURATION_RE.exec(norm)
  if (dm?.[1]) {
    const durationMs = parseDurationExpression(dm[1])
    if (durationMs === null || !Number.isFinite(durationMs)) return fail('invalid_time')
    if (durationMs <= 0) return fail('past')
    if (durationMs > HORIZON_MS) return fail('too_far')
    const dueAt = nowMs + Math.round(durationMs)
    if (dueAt <= nowMs) return fail('past')
    if (dueAt - nowMs > HORIZON_MS) return fail('too_far')
    const leftover = norm.slice(0, dm.index) + norm.slice(dm.index + dm[0].length)
    const title = cleanTitle(leftover, DEFAULT_TITLE_TIMED)
    if (codePointLength(title) > MAX_TITLE_CODE_POINTS) return fail('title_too_long')
    return {
      ok: true,
      dueAt,
      title,
      timeKind: 'duration',
      timeSource: 'explicit',
      matchedText: dm[0].trim()
    }
  }

  // 2. Clock candidates, left to right.
  const clockRe = new RegExp(CLOCK_RE.source, 'g')
  let cm: RegExpExecArray | null
  while ((cm = clockRe.exec(norm)) !== null) {
    const g = cm.groups ?? {}
    let hourRaw: number | null
    let minute = 0
    let hourToken = ''
    let hasMinuteToken = false
    let hasSpecial = false
    if (g['cHour'] !== undefined) {
      hourRaw = parseNumberToken(g['cHour'])
      minute = parseNumberToken(g['cMin'] ?? '') ?? NaN
      hasMinuteToken = true
    } else {
      hourToken = g['dHour'] ?? ''
      hourRaw = parseNumberToken(hourToken)
      if (g['dSpecial'] !== undefined) {
        hasSpecial = true
        minute = g['dSpecial'] === '半' ? 30 : g['dSpecial'] === '一刻' ? 15 : g['dSpecial'] === '三刻' ? 45 : 0
      } else if (g['dMin'] !== undefined) {
        hasMinuteToken = true
        minute = parseNumberToken(g['dMin']) ?? NaN
      }
    }
    if (hourRaw === null || !Number.isFinite(hourRaw) || !Number.isFinite(minute)) {
      return fail('invalid_time')
    }

    const prefixRaw = norm.slice(0, cm.index)
    const prefix = analyzePrefix(prefixRaw)
    if (prefix.kind === 'longTerm') return fail(prefix.error)

    // Chinese "一点" without period/date/minute is usually an adverb
    // ("快一点", "早一点") unless it starts the phrase or follows a filler.
    if (hourToken === '一' && !hasMinuteToken && !hasSpecial && prefix.consumedLength === 0) {
      if (isAdverbYiDian(prefixRaw)) continue
    }

    const resolved = resolveTime(hourRaw, minute, prefix.date, prefix.period, nowMs)
    if (!resolved.ok) return fail(resolved.code)

    const cutStart = cm.index - prefix.consumedLength
    const leftover = norm.slice(0, cutStart) + norm.slice(cm.index + cm[0].length)
    const title = cleanTitle(leftover, DEFAULT_TITLE_CLOCK)
    if (codePointLength(title) > MAX_TITLE_CODE_POINTS) return fail('title_too_long')
    return {
      ok: true,
      dueAt: resolved.dueAt,
      title,
      timeKind: 'clock',
      timeSource: 'explicit',
      matchedText: norm.slice(cutStart, cm.index + cm[0].length).trim()
    }
  }

  // 3. No valid explicit time: look for unsupported/incomplete time expressions.
  const markers = scanMarkers(norm, nowMs)
  if (!markers.ok) return fail(markers.code)

  // 4. No time expression at all: fallback duration (slider value, default 10 minutes).
  const dueAt = nowMs + resolveFallbackDuration(options?.defaultDurationMs)
  const title = cleanTitle(norm, DEFAULT_TITLE_TIMED)
  if (codePointLength(title) > MAX_TITLE_CODE_POINTS) return fail('title_too_long')
  return {
    ok: true,
    dueAt,
    title,
    timeKind: 'default',
    timeSource: 'default',
    matchedText: ''
  }
}
