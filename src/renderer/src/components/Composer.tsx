import { useMemo, useRef } from 'react'
import type { JSX, KeyboardEvent, RefObject } from 'react'
import { parseReminderInput } from '../../../shared/parser'
import { formatClock, formatDurationMinutes, formatRelativeShort } from '../../../shared/time'
import { appendTranscript } from '../lib/voiceText'
import { DurationSlider } from './DurationSlider'
import { CircleAlertIcon, MicIcon } from './icons'

export type ComposerVoicePhase = 'idle' | 'starting' | 'listening'

export interface ComposerVoiceState {
  phase: ComposerVoicePhase
  interim: string
  error: string | null
  toggle: () => void
}

export interface ComposerProps {
  draft: string
  now: number
  isSubmitting: boolean
  canSubmit: boolean
  submitError: string | null
  voice: ComposerVoiceState
  inputRef: RefObject<HTMLInputElement | null>
  durationMinutes: number
  onDurationChange: (minutes: number) => void
  onDraftChange: (value: string) => void
  onSubmit: () => void
}

const BLANK_RE = /^[\s\p{P}]*$/u
const DEFAULT_PLACEHOLDER = '说一件事，比如「20 分钟后关火」'

export function Composer({
  draft,
  now,
  isSubmitting,
  canSubmit,
  submitError,
  voice,
  inputRef,
  durationMinutes,
  onDurationChange,
  onDraftChange,
  onSubmit
}: ComposerProps): JSX.Element {
  const composingRef = useRef(false)
  const listening = voice.phase === 'listening'
  const starting = voice.phase === 'starting'
  const voiceActive = listening || starting
  const readOnly = voiceActive || isSubmitting

  const liveText = listening ? appendTranscript(draft, voice.interim) : draft
  const blank = BLANK_RE.test(liveText.trim())
  const preview = useMemo(
    () => parseReminderInput(liveText, now, { defaultDurationMs: durationMinutes * 60_000 }),
    [liveText, now, durationMinutes]
  )
  const explicitTime = !blank && preview.ok && preview.timeSource === 'explicit'
  const inputValue = liveText
  const placeholder = starting && draft.length === 0
    ? '正在启动语音…'
    : listening && draft.length === 0 && voice.interim.length === 0
      ? '正在听… 说出提醒，例如「十分钟后关火」'
      : DEFAULT_PLACEHOLDER

  let status: JSX.Element
  if (voice.error || submitError) {
    status = (
      <span className="status-error" data-testid="composer-error">
        <CircleAlertIcon size={15} />
        <span>{voice.error ?? submitError}</span>
      </span>
    )
  } else if (starting) {
    status = (
      <span className="status-neutral">
        <span className="status-wave" aria-hidden="true" />
        正在启动语音识别…
      </span>
    )
  } else if (listening && voice.interim.length === 0 && draft.trim().length === 0) {
    status = (
      <span className="status-neutral">
        <span className="status-wave" aria-hidden="true" />
        正在听… 说出提醒，例如「十分钟后关火」
      </span>
    )
  } else if (blank) {
    status = (
      <span className="status-hint" data-testid="composer-hint">
        没写时间就按滑杆选的 {formatDurationMinutes(durationMinutes)} 提醒
      </span>
    )
  } else if (!preview.ok) {
    status = (
      <span className="status-error" data-testid="composer-error">
        <CircleAlertIcon size={15} />
        <span>{preview.message}</span>
      </span>
    )
  } else {
    const clock = formatClock(preview.dueAt)
    const relative = formatRelativeShort(preview.dueAt - now)
    const isDefault = preview.timeSource === 'default'
    const prefix = isDefault
      ? `${relative} · ${clock} 提醒「`
      : `${clock} · ${relative}提醒「`
    const fullText = `${prefix}${preview.title}」`
    status = (
      <span className="status-preview" data-testid="composer-preview">
        <span className="preview-dot" aria-hidden="true" />
        <span className="preview-text" title={fullText}>
          <span>{prefix}</span>
          <strong>{preview.title}</strong>
          <span>」</span>
        </span>
      </span>
    )
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      onSubmit()
    }
  }

  return (
    <div className="composer" data-testid="composer">
      <div className="composer-row">
        <input
          ref={inputRef}
          className="composer-input"
          data-testid="composer-input"
          type="text"
          aria-label="提醒内容"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          value={inputValue}
          placeholder={placeholder}
          readOnly={readOnly}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onCompositionStart={() => {
            composingRef.current = true
          }}
          onCompositionEnd={() => {
            composingRef.current = false
          }}
        />
        <button
          type="button"
          className={`mic-button${listening ? ' is-listening' : ''}${starting ? ' is-starting' : ''}`}
          data-testid="mic-button"
          aria-label={listening ? '停止语音输入' : '开始语音输入'}
          aria-pressed={listening}
          title={listening ? '停止语音输入' : '语音输入'}
          disabled={starting || isSubmitting}
          onClick={() => voice.toggle()}
        >
          <MicIcon size={19} />
        </button>
      </div>

      <DurationSlider
        minutes={durationMinutes}
        now={now}
        disabled={readOnly}
        locked={explicitTime}
        canSubmit={canSubmit}
        isSubmitting={isSubmitting}
        onChange={onDurationChange}
        onSubmit={onSubmit}
      />

      <div className="composer-status" data-testid="composer-status">
        {status}
      </div>
    </div>
  )
}
