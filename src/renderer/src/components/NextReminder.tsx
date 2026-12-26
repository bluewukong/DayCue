import type { CSSProperties, JSX } from 'react'
import type { Reminder } from '../../../shared/types'
import { progressFraction } from '../../../shared/reminders'
import {
  formatClock,
  formatCountdown,
  formatDateLabel,
  formatFullDateForAria,
  formatRemainingSpoken
} from '../../../shared/time'

export interface NextReminderProps {
  reminder: Reminder | null
  now: number
}

/**
 * Compact status strip that replaces the old dial: shows the current clock and
 * the earliest scheduled reminder with a thin linear progress bar.
 */
export function NextReminder({ reminder, now }: NextReminderProps): JSX.Element {
  const active = reminder !== null
  let fraction = 0
  let countdown = ''
  let dueLabel = ''
  let ariaLabel = ''

  if (reminder) {
    fraction = progressFraction(reminder, now)
    const remaining = Math.max(0, reminder.dueAt - now)
    countdown = formatCountdown(remaining)
    dueLabel = `${formatClock(reminder.dueAt)} 提醒`
    ariaLabel = `下一个提醒：${reminder.title}，${formatClock(reminder.dueAt)} 到期，${formatRemainingSpoken(remaining)}。`
  } else {
    ariaLabel = `现在 ${formatClock(now)}，${formatFullDateForAria(now)}，没有待提醒事项。`
  }

  const progressStyle = { '--next-progress': `${fraction * 100}%` } as CSSProperties

  return (
    <section
      className={`next-bar ${active ? 'next-bar--active' : 'next-bar--idle'}`}
      data-testid="next-reminder"
      style={progressStyle}
      aria-label={ariaLabel}
    >
      <span className="next-clock">{formatClock(now)}</span>
      <span className="next-date">{formatDateLabel(now)}</span>

      {reminder ? (
        <>
          <span className="next-divider" aria-hidden="true" />
          <span className="next-eyebrow">
            <span className="next-dot" aria-hidden="true" />
            下一个提醒
          </span>
          <span className="next-title" data-testid="next-title" title={reminder.title}>
            {reminder.title}
          </span>
          <span className="next-due" data-testid="next-due">
            {dueLabel}
          </span>
          <span className="next-countdown" data-testid="next-countdown">
            {countdown}
          </span>
        </>
      ) : (
        <>
          <span className="next-divider" aria-hidden="true" />
          <span className="next-idle">没有待提醒事项</span>
        </>
      )}
      {reminder && <span className="next-progress" aria-hidden="true" />}
    </section>
  )
}
