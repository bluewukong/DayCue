import type { CSSProperties, JSX } from 'react'
import { formatClock, formatDurationMinutes } from '../../../shared/time'
import { ArrowUpIcon } from './icons'

export const MIN_DURATION_MINUTES = 1
export const MAX_DURATION_MINUTES = 24 * 60
export const DEFAULT_DURATION_MINUTES = 10

const RANGE = MAX_DURATION_MINUTES - MIN_DURATION_MINUTES

export function clampDurationMinutes(raw: number): number {
  if (!Number.isFinite(raw)) return DEFAULT_DURATION_MINUTES
  return Math.min(MAX_DURATION_MINUTES, Math.max(MIN_DURATION_MINUTES, Math.round(raw)))
}

export interface DurationSliderProps {
  minutes: number
  now: number
  /** Disabled while listening/submitting. */
  disabled: boolean
  /** True when the draft text already contains an explicit time phrase. */
  locked: boolean
  canSubmit: boolean
  isSubmitting: boolean
  onChange: (minutes: number) => void
  onSubmit: () => void
}

/**
 * Continuous one-minute "how long from now" slider (1 minute to 24 hours)
 * embedded in the composer; it sets the fallback time for the reminder being written.
 */
export function DurationSlider({
  minutes,
  now,
  disabled,
  locked,
  canSubmit,
  isSubmitting,
  onChange,
  onSubmit
}: DurationSliderProps): JSX.Element {
  const clamped = clampDurationMinutes(minutes)
  const label = formatDurationMinutes(clamped)
  const dueAt = now + clamped * 60_000
  const fill = ((clamped - MIN_DURATION_MINUTES) / RANGE) * 100
  const sliderStyle = { '--slider-fill': `${fill}%` } as CSSProperties

  return (
    <div
      className={`duration-control${locked ? ' is-locked' : ''}`}
      data-testid="duration-control"
    >
      <div className="duration-head">
        <div className="duration-titles">
          <span className="duration-eyebrow">多久后提醒</span>
          <output
            className="duration-value"
            data-testid="duration-value"
            htmlFor="duration-slider"
          >
            {label}
          </output>
        </div>
        <span className="duration-due" data-testid="duration-due">
          {locked ? '输入里已指定时间，以输入为准' : `约 ${formatClock(dueAt)} 提醒`}
        </span>
      </div>

      <div className="duration-action-row">
        <div className="slider-wrap">
          <input
            id="duration-slider"
            className="duration-slider"
            data-testid="duration-slider"
            type="range"
            min={MIN_DURATION_MINUTES}
            max={MAX_DURATION_MINUTES}
            step={1}
            value={clamped}
            style={sliderStyle}
            aria-label="多久后提醒（分钟）"
            aria-valuetext={label}
            disabled={disabled || locked}
            onChange={(event) => {
              onChange(clampDurationMinutes(Number(event.target.value)))
            }}
          />
          <div className="slider-ticks" aria-hidden="true">
            <span>1 分钟</span>
            <span>6 小时</span>
            <span>12 小时</span>
            <span>18 小时</span>
            <span>24 小时</span>
          </div>
        </div>

        <button
          type="button"
          className="create-button"
          data-testid="send-button"
          aria-label={`创建提醒：${label}后`}
          title="创建提醒（Enter）"
          disabled={!canSubmit || isSubmitting}
          onClick={() => onSubmit()}
        >
          <span>{isSubmitting ? '创建中…' : '创建提醒'}</span>
          <ArrowUpIcon size={16} />
        </button>
      </div>
    </div>
  )
}
