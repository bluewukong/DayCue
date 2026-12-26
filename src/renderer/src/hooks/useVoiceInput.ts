import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_INPUT_CODE_POINTS } from '../../../shared/constants'
import type { VoiceErrorCode } from '../../../shared/types'
import { appendTranscript, codePointLength, normalizeVoiceError } from '../lib/voiceText'

export type VoicePhase = 'idle' | 'starting' | 'listening'

export interface VoiceUiState {
  phase: VoicePhase
  interim: string
  hasFinal: boolean
  error: string | null
  toggle: () => void
  stop: () => void
  clearError: () => void
}

export interface UseVoiceInputOptions {
  draft: string
  onDraftChange: (next: string) => void
}

/**
 * Renderer-side voice state machine. All timing (1.5s auto-end, 15s timeout)
 * and terminal-event guarantees live in the main-process VoiceBridge; this hook
 * only maps events onto UI state and the draft.
 */
export function useVoiceInput(options: UseVoiceInputOptions): VoiceUiState {
  const [phase, setPhaseState] = useState<VoicePhase>('idle')
  const [interim, setInterimState] = useState('')
  const [hasFinal, setHasFinalState] = useState(false)
  const [error, setErrorState] = useState<string | null>(null)

  const phaseRef = useRef<VoicePhase>('idle')
  const interimRef = useRef('')
  const hasFinalRef = useRef(false)
  const errorRef = useRef<string | null>(null)
  const draftRef = useRef(options.draft)
  const onDraftChangeRef = useRef(options.onDraftChange)

  draftRef.current = options.draft
  onDraftChangeRef.current = options.onDraftChange

  const setPhase = useCallback((next: VoicePhase): void => {
    phaseRef.current = next
    setPhaseState(next)
  }, [])
  const setInterim = useCallback((next: string): void => {
    interimRef.current = next
    setInterimState(next)
  }, [])
  const setHasFinal = useCallback((next: boolean): void => {
    hasFinalRef.current = next
    setHasFinalState(next)
  }, [])
  const setError = useCallback((next: string | null): void => {
    errorRef.current = next
    setErrorState(next)
  }, [])

  const stop = useCallback((): void => {
    if (phaseRef.current === 'idle') return
    const api = window.daycue
    if (api) {
      void api.voice.stop().catch(() => undefined)
    }
    setPhase('idle')
    setInterim('')
    setHasFinal(false)
  }, [setHasFinal, setInterim, setPhase])

  const clearError = useCallback((): void => {
    if (errorRef.current !== null) setError(null)
  }, [setError])

  const toggle = useCallback((): void => {
    if (phaseRef.current === 'listening') {
      stop()
      return
    }
    if (phaseRef.current === 'starting') return
    const api = window.daycue
    if (!api) {
      setError(normalizeVoiceError('unavailable').message)
      return
    }
    setError(null)
    setInterim('')
    setHasFinal(false)
    setPhase('starting')
    api.voice
      .start()
      .then((res) => {
        if (!res.ok && phaseRef.current === 'starting') {
          setPhase('idle')
          setError(res.error.message)
        }
      })
      .catch(() => {
        if (phaseRef.current === 'starting') {
          setPhase('idle')
          setError(normalizeVoiceError('unknown').message)
        }
      })
  }, [setError, setHasFinal, setInterim, setPhase, stop])

  useEffect(() => {
    const api = window.daycue
    if (!api) return
    let active = true
    const unsubscribe = api.voice.onEvent((event) => {
      if (!active) return
      switch (event.type) {
        case 'ready':
          if (phaseRef.current === 'starting' || phaseRef.current === 'listening') setPhase('listening')
          break
        case 'hypothesis':
          if (phaseRef.current === 'listening' && event.text.trim().length > 0) setInterim(event.text)
          break
        case 'result': {
          if (phaseRef.current !== 'listening') break
          const text = event.text.trim()
          if (text.length === 0) break
          const appended = appendTranscript(draftRef.current, text)
          if (codePointLength(appended) > MAX_INPUT_CODE_POINTS) {
            // Do not modify or truncate the draft; end the session with too-long.
            setError(normalizeVoiceError('too-long').message)
            setInterim('')
            setHasFinal(false)
            setPhase('idle')
            void api.voice.stop().catch(() => undefined)
            break
          }
          draftRef.current = appended
          onDraftChangeRef.current(appended)
          setInterim('')
          setHasFinal(true)
          setError(null)
          break
        }
        case 'error': {
          const normalized = normalizeVoiceError(event.code as VoiceErrorCode)
          setPhase('idle')
          setInterim('')
          setHasFinal(false)
          setError(event.message || normalized.message)
          break
        }
        case 'end':
          setPhase('idle')
          setInterim('')
          setHasFinal(false)
          break
      }
    })
    return () => {
      active = false
      unsubscribe()
      if (phaseRef.current !== 'idle') {
        void api.voice.stop().catch(() => undefined)
      }
    }
  }, [setError, setHasFinal, setInterim, setPhase])

  return { phase, interim, hasFinal, error, toggle, stop, clearError }
}
