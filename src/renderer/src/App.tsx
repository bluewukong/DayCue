import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { JSX } from 'react'
import { parseReminderInput } from '../../shared/parser'
import { getNextScheduled, getRingingQueue, getScheduled } from '../../shared/reminders'
import { AlarmOverlay } from './components/AlarmOverlay'
import { Composer } from './components/Composer'
import { DEFAULT_DURATION_MINUTES, clampDurationMinutes } from './components/DurationSlider'
import { NextReminder } from './components/NextReminder'
import { TitleBar } from './components/TitleBar'
import { UpcomingList } from './components/UpcomingList'
import { XIcon } from './components/icons'
import { useChime } from './hooks/useChime'
import { useNow } from './hooks/useNow'
import { useReminders } from './hooks/useReminders'
import { useVoiceInput } from './hooks/useVoiceInput'

const SUBMIT_FALLBACK = '无法保存到本机，请检查磁盘空间或权限后重试。'

export function App(): JSX.Element {
  const now = useNow(250)
  const {
    snapshot,
    ready,
    initError,
    busyActionId,
    toast,
    clearToast,
    create,
    cancel,
    complete,
    snooze
  } = useReminders()

  const [draft, setDraft] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [durationMinutes, setDurationMinutes] = useState(DEFAULT_DURATION_MINUTES)
  const [pinned, setPinned] = useState(false)
  const [chimeEnabled, setChimeEnabled] = useState(true)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const shellRef = useRef<HTMLDivElement | null>(null)
  const submitGuardRef = useRef(false)

  const handleDraftChange = useCallback((next: string): void => {
    setDraft(next)
    setSubmitError(null)
  }, [])

  const voice = useVoiceInput({ draft, onDraftChange: handleDraftChange })
  const { clearError: clearVoiceError } = voice

  const handleUserInput = useCallback(
    (value: string): void => {
      setDraft(value)
      setSubmitError(null)
      clearVoiceError()
    },
    [clearVoiceError]
  )

  const reminders = snapshot?.reminders ?? []
  const ringing = getRingingQueue(reminders)
  const activeAlarm = ringing[0] ?? null
  const activeAlarmId = activeAlarm?.id ?? null
  const queueCount = Math.max(0, ringing.length - 1)
  const scheduled = getScheduled(reminders)
  const nextScheduled = getNextScheduled(reminders)
  const hasRinging = ringing.length > 0

  useChime(hasRinging, chimeEnabled)

  useEffect(() => {
    const api = window.daycue
    if (!api) return
    let active = true
    api.app
      .getInfo()
      .then((info) => {
        if (active) setChimeEnabled(info.chimeEnabled)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const handle = window.requestAnimationFrame(() => inputRef.current?.focus())
    return () => window.cancelAnimationFrame(handle)
  }, [])

  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    if (activeAlarmId) shell.setAttribute('inert', '')
    else shell.removeAttribute('inert')
    return () => {
      shell.removeAttribute('inert')
    }
  }, [activeAlarmId])

  const draftParse = useMemo(
    () => parseReminderInput(draft, now, { defaultDurationMs: durationMinutes * 60_000 }),
    [draft, now, durationMinutes]
  )
  const canSubmit =
    ready &&
    !isSubmitting &&
    activeAlarm === null &&
    (voice.phase === 'listening'
      ? voice.hasFinal && draftParse.ok
      : voice.phase === 'starting'
        ? false
        : draftParse.ok)

  const submit = async (): Promise<void> => {
    if (submitGuardRef.current || activeAlarm) return
    if (voice.phase === 'starting') return
    const submitted = draft
    const parsed = parseReminderInput(submitted, Date.now(), {
      defaultDurationMs: durationMinutes * 60_000
    })
    if (voice.phase === 'listening') {
      if (!voice.hasFinal || !parsed.ok) return
      voice.stop()
    } else if (!parsed.ok) {
      return
    }
    if (submitGuardRef.current) return
    submitGuardRef.current = true
    setIsSubmitting(true)
    setSubmitError(null)
    try {
      const res = await create(submitted, durationMinutes * 60_000)
      if (res.ok) {
        setDraft('')
        setSubmitError(null)
        clearVoiceError()
      } else if (res.error.code !== 'empty') {
        setSubmitError(res.error.message)
      }
    } catch {
      setSubmitError(SUBMIT_FALLBACK)
    } finally {
      submitGuardRef.current = false
      setIsSubmitting(false)
      window.requestAnimationFrame(() => inputRef.current?.focus())
    }
  }

  const prevVoicePhaseRef = useRef(voice.phase)
  useEffect(() => {
    const previous = prevVoicePhaseRef.current
    prevVoicePhaseRef.current = voice.phase
    if (previous !== 'idle' && voice.phase === 'idle' && !activeAlarm) {
      const handle = window.requestAnimationFrame(() => inputRef.current?.focus())
      return () => window.cancelAnimationFrame(handle)
    }
    return undefined
  }, [voice.phase, activeAlarm])

  // While listening, once a final result exists, Enter should finish listening
  // and create even if focus is still on the microphone button.
  useEffect(() => {
    if (voice.phase !== 'listening') return undefined
    const handler = (event: KeyboardEvent): void => {
      if (event.key !== 'Enter' || event.isComposing || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
        return
      }
      const target = event.target as HTMLElement | null
      const tag = target?.tagName ?? ''
      if (tag === 'INPUT' || tag === 'TEXTAREA') return // Composer handles Enter on the input.
      if (tag === 'BUTTON') {
        const testId = target?.getAttribute('data-testid')
        if (testId !== 'mic-button' && testId !== 'send-button') return
      }
      event.preventDefault()
      void submit()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
    // submit is intentionally re-bound to the latest draft/voice state on each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.phase, voice.hasFinal, draft, activeAlarm, isSubmitting, voice.interim])

  const handleDurationChange = useCallback((minutes: number): void => {
    setDurationMinutes(clampDurationMinutes(minutes))
  }, [])

  const handleTogglePin = async (): Promise<void> => {
    try {
      const next = await window.daycue.window.togglePin()
      setPinned(next)
    } catch {
      // ignore
    }
  }

  const handleComplete = (): void => {
    if (activeAlarm) void complete(activeAlarm.id)
  }
  const handleSnooze = (): void => {
    if (activeAlarm) void snooze(activeAlarm.id)
  }

  if (!window.daycue) {
    return <div className="fatal-screen">DayCue 无法初始化</div>
  }

  const platform = window.daycue.platform
  const displayToast = toast ?? initError

  return (
    <div className="window-frame">
      <div
        ref={shellRef}
        className={`app-shell${activeAlarm ? ' has-alarm' : ''}`}
        data-testid="app-shell"
        aria-hidden={activeAlarm ? true : undefined}
      >
        <TitleBar
          platform={platform}
          now={now}
          pinned={pinned}
          onTogglePin={() => {
            void handleTogglePin()
          }}
          onMinimize={() => window.daycue.window.minimize()}
          onHide={() => window.daycue.window.hide()}
        />

        <main className="app-body">
          <NextReminder reminder={nextScheduled} now={now} />

          <Composer
            draft={draft}
            now={now}
            isSubmitting={isSubmitting}
            canSubmit={canSubmit}
            submitError={submitError}
            voice={voice}
            inputRef={inputRef}
            durationMinutes={durationMinutes}
            onDurationChange={handleDurationChange}
            onDraftChange={handleUserInput}
            onSubmit={() => {
              void submit()
            }}
          />

          <UpcomingList
            reminders={scheduled}
            now={now}
            busyActionId={busyActionId}
            onCancel={(id) => {
              void cancel(id)
            }}
          />
          <footer className="microcopy">只记 24 小时 · 没写时间按滑杆时长 · 完成即消失</footer>
        </main>

        {displayToast && (
          <div className="toast" data-testid="toast" role="status" aria-live="polite">
            <span>{displayToast}</span>
            {toast && (
              <button type="button" className="toast-close" aria-label="关闭提示" onClick={clearToast}>
                <XIcon size={14} />
              </button>
            )}
          </div>
        )}
      </div>

      {activeAlarm && (
        <AlarmOverlay
          active={activeAlarm}
          queueCount={queueCount}
          busy={busyActionId === activeAlarm.id}
          onComplete={handleComplete}
          onSnooze={handleSnooze}
        />
      )}
    </div>
  )
}
