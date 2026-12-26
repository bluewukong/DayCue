import type { JSX } from 'react'
import type { Reminder } from '../../../shared/types'
import { formatClock, formatDayTag, formatRelativeShort } from '../../../shared/time'
import { XIcon } from './icons'

export interface UpcomingListProps {
  reminders: Reminder[]
  now: number
  busyActionId: string | null
  onCancel: (id: string) => void
}

function EmptyState(): JSX.Element {
  return (
    <div className="empty-state" data-testid="empty-state">
      <svg className="empty-art" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <circle cx="32" cy="32" r="23" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="2" />
        <path
          d="M32 9a23 23 0 0 1 19.9 11.5"
          fill="none"
          stroke="#EB5737"
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity="0.75"
        />
        <circle cx="32" cy="32" r="4" fill="#EB5737" opacity="0.85" />
      </svg>
      <p className="empty-title">接下来还没有提醒</p>
      <p className="empty-sub">说一件 24 小时内的事，到点后再见。</p>
    </div>
  )
}

export function UpcomingList({
  reminders,
  now,
  busyActionId,
  onCancel
}: UpcomingListProps): JSX.Element {
  return (
    <section className="upcoming" aria-label="接下来">
      <div className="upcoming-header">
        <h2 className="upcoming-title">接下来</h2>
        {reminders.length > 0 && (
          <span className="upcoming-count" data-testid="list-count">
            {reminders.length} 个
          </span>
        )}
      </div>
      <div className="upcoming-scroll" data-testid="upcoming-list">
        {reminders.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="reminder-list">
            {reminders.map((r, index) => {
              const relative = formatRelativeShort(r.dueAt - now)
              return (
                <li
                  key={r.id}
                  className={`reminder-row${index === 0 ? ' is-nearest' : ''}`}
                  data-testid="reminder-row"
                  data-reminder-id={r.id}
                >
                  <div className="row-time-block">
                    <span className="row-time">{formatClock(r.dueAt)}</span>
                    <span className="row-day" data-testid="row-day">
                      {formatDayTag(r.dueAt, now)}
                    </span>
                  </div>
                  <div className="row-content">
                    <span className="row-title" title={r.title}>
                      {r.title}
                    </span>
                    <span className="row-relative" data-testid="row-relative">
                      {relative}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="row-cancel"
                    data-testid="cancel-button"
                    aria-label={`取消提醒：${r.title}`}
                    title="取消提醒"
                    disabled={busyActionId === r.id}
                    onClick={() => onCancel(r.id)}
                  >
                    <XIcon size={15} />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
