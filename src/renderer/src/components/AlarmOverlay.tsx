import { useEffect, useRef, useState } from 'react'
import type { JSX, KeyboardEvent } from 'react'
import type { Reminder } from '../../../shared/types'
import { formatClock } from '../../../shared/time'
import { BellIcon, CheckIcon, TimerResetIcon } from './icons'

export interface AlarmOverlayProps {
  active: Reminder
  queueCount: number
  busy: boolean
  onComplete: () => void
  onSnooze: () => void
}

const HINT_COMPLETE = '按 Enter 完成'
const HINT_SNOOZE = '按 Enter 推迟'

export function AlarmOverlay({
  active,
  queueCount,
  busy,
  onComplete,
  onSnooze
}: AlarmOverlayProps): JSX.Element {
  const completeRef = useRef<HTMLButtonElement | null>(null)
  const snoozeRef = useRef<HTMLButtonElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const [hint, setHint] = useState(HINT_COMPLETE)

  // Save the element focused before the overlay opened; restore after it closes.
  useEffect(() => {
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    return () => {
      const previous = previousFocusRef.current
      previousFocusRef.current = null
      if (previous && document.contains(previous)) {
        try {
          previous.focus()
        } catch {
          // ignore
        }
      }
    }
  }, [])

  // On show or when the active reminder changes: default focus + hint reset.
  useEffect(() => {
    setHint(HINT_COMPLETE)
    const handle = window.requestAnimationFrame(() => {
      completeRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(handle)
  }, [active.id])

  const handleCardKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Tab') return
    const complete = completeRef.current
    const snooze = snoozeRef.current
    const items = [complete, snooze].filter((el): el is HTMLButtonElement => el !== null && !el.disabled)
    if (items.length === 0) {
      event.preventDefault()
      return
    }
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement)
    let nextIndex: number
    if (currentIndex < 0) nextIndex = event.shiftKey ? items.length - 1 : 0
    else nextIndex = (currentIndex + (event.shiftKey ? -1 : 1) + items.length) % items.length
    event.preventDefault()
    items[nextIndex]?.focus()
  }

  return (
    <div className="alarm-backdrop" data-testid="alarm-overlay" role="presentation">
      <div
        className="alarm-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="alarm-title"
        aria-describedby="alarm-due"
        data-testid="alarm-card"
        onKeyDown={handleCardKeyDown}
      >
        <div className="alarm-bell" aria-hidden="true">
          <span className="alarm-bell-halo" />
          <span className="alarm-bell-icon">
            <BellIcon size={30} />
          </span>
        </div>
        <p className="alarm-eyebrow">到时间了</p>
        <h2 id="alarm-title" className="alarm-title" data-testid="alarm-title">
          {active.title}
        </h2>
        <p id="alarm-due" className="alarm-due" data-testid="alarm-due">
          原定 {formatClock(active.dueAt)} 提醒
        </p>
        {queueCount > 0 && (
          <p className="alarm-queue" data-testid="alarm-queue">
            之后还有 {queueCount} 个，会一个个来
          </p>
        )}
        <div className="alarm-actions">
          <button
            ref={completeRef}
            type="button"
            className="alarm-primary"
            data-testid="alarm-complete"
            disabled={busy}
            onFocus={() => setHint(HINT_COMPLETE)}
            onClick={onComplete}
          >
            <CheckIcon size={19} />
            <span>完成了</span>
          </button>
          <button
            ref={snoozeRef}
            type="button"
            className="alarm-secondary"
            data-testid="alarm-snooze"
            disabled={busy}
            onFocus={() => setHint(HINT_SNOOZE)}
            onClick={onSnooze}
          >
            <TimerResetIcon size={18} />
            <span>5 分钟后再提醒</span>
          </button>
        </div>
        <p className="alarm-hint" data-testid="alarm-hint" aria-hidden="true">
          {hint}
        </p>
      </div>
    </div>
  )
}
