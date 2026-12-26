const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value)
}

export function codePointLength(value: string): number {
  return [...value].length
}

export function sliceCodePoints(value: string, max: number): string {
  return [...value].slice(0, max).join('')
}

export function formatClock(ts: number): string {
  const d = new Date(ts)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** Human-readable whole-minute duration, e.g. 25 -> "25 分钟", 90 -> "1 小时 30 分钟". */
export function formatDurationMinutes(totalMinutes: number): string {
  const safe = Number.isFinite(totalMinutes) ? Math.max(1, Math.round(totalMinutes)) : 1
  if (safe < 60) return `${safe} 分钟`
  const hours = Math.floor(safe / 60)
  const minutes = safe % 60
  return minutes === 0 ? `${hours} 小时` : `${hours} 小时 ${minutes} 分钟`
}

function localDayIndex(ts: number): number {
  const d = new Date(ts)
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000)
}

export function formatDayTag(ts: number, now: number): string {
  const diff = localDayIndex(ts) - localDayIndex(now)
  if (diff === 0) return '今天'
  if (diff === 1) return '明天'
  const d = new Date(ts)
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`
}

export function formatDateLabel(now: number): string {
  const d = new Date(now)
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · ${WEEKDAYS[d.getDay()]}`
}

/**
 * Short relative phrase for list rows and preview. Rounds up to stay aligned
 * with the countdown and preview (a freshly created "20 分钟后" stays 20).
 */
export function formatRelativeShort(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '已到时间'
  const totalSec = Math.max(1, Math.ceil(ms / 1000))
  const totalMin = Math.max(1, Math.ceil(ms / 60_000))
  if (totalMin < 1 || totalSec < 60) return `${totalSec} 秒后`
  if (totalMin < 60) return `${totalMin} 分钟后`
  const hours = Math.floor(totalMin / 60)
  const mins = totalMin % 60
  return mins === 0 ? `${hours} 小时后` : `${hours} 小时 ${mins} 分钟后`
}

export function formatCountdown(remainingMs: number): string {
  const safe = Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : 0
  const totalSec = Math.ceil(safe / 1000)
  if (totalSec >= 3600) {
    const hours = Math.floor(totalSec / 3600)
    const minutes = Math.floor((totalSec % 3600) / 60)
    const seconds = totalSec % 60
    return `${hours}:${pad2(minutes)}:${pad2(seconds)}`
  }
  const minutes = Math.floor(totalSec / 60)
  const seconds = totalSec % 60
  return `${pad2(minutes)}:${pad2(seconds)}`
}

/** Accessible summary fragments for the kitchen timer dial. */
export function formatRemainingSpoken(remainingMs: number): string {
  const safe = Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : 0
  const totalSec = Math.ceil(safe / 1000)
  if (totalSec <= 0) return '已到时间'
  if (totalSec < 60) return `还剩 ${totalSec} 秒`
  const totalMin = Math.ceil(totalSec / 60)
  if (totalMin < 60) return `还剩 ${totalMin} 分钟`
  const hours = Math.floor(totalMin / 60)
  const mins = totalMin % 60
  return mins === 0 ? `还剩 ${hours} 小时` : `还剩 ${hours} 小时 ${mins} 分钟`
}

export function formatFullDateForAria(now: number): string {
  const d = new Date(now)
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 ${WEEKDAYS[d.getDay()]}`
}
