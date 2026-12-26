import { useCallback, useEffect, useRef, useState } from 'react'
import type { ActionResponse, CreateReminderResult, ReminderSnapshot } from '../../../shared/types'

const STORE_ERROR_FALLBACK = '无法保存到本机，请检查磁盘空间或权限后重试。'
const ACTION_FALLBACK = '操作失败，请重试。'
const LOAD_FALLBACK = '无法读取本机提醒，请重启应用后再试。'

export interface UseRemindersResult {
  snapshot: ReminderSnapshot | null
  ready: boolean
  initError: string | null
  busyActionId: string | null
  toast: string | null
  clearToast: () => void
  create: (text: string, defaultDurationMs?: number) => Promise<CreateReminderResult>
  cancel: (id: string) => Promise<void>
  complete: (id: string) => Promise<void>
  snooze: (id: string) => Promise<void>
}

/**
 * Subscribes to main-process snapshots (subscribe first, then initial get;
 * ignore a stale get result if a push arrived first) and wraps reminder actions.
 */
export function useReminders(): UseRemindersResult {
  const [snapshot, setSnapshot] = useState<ReminderSnapshot | null>(null)
  const [initError, setInitError] = useState<string | null>(null)
  const [busyActionId, setBusyActionId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const actionLockRef = useRef(false)
  const toastTimerRef = useRef<number | null>(null)

  const clearToast = useCallback((): void => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
      toastTimerRef.current = null
    }
    setToast(null)
  }, [])

  const showToast = useCallback((message: string): void => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    setToast(message)
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null
      setToast(null)
    }, 3500)
  }, [])

  useEffect(() => {
    const api = window.daycue
    if (!api) {
      setInitError('DayCue 无法初始化')
      return
    }
    let active = true
    let pushed = false
    const unsubscribe = api.reminders.onChanged((next) => {
      pushed = true
      if (active) {
        setSnapshot(next)
        setInitError(null)
      }
    })
    api.reminders
      .getSnapshot()
      .then((initial) => {
        if (active && !pushed) setSnapshot(initial)
      })
      .catch(() => {
        if (active) setInitError(LOAD_FALLBACK)
      })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
        toastTimerRef.current = null
      }
    }
  }, [])

  const performAction = useCallback(
    async (id: string, action: (targetId: string) => Promise<ActionResponse>): Promise<void> => {
      if (actionLockRef.current) return
      actionLockRef.current = true
      setBusyActionId(id)
      try {
        const res = await action(id)
        if (res.ok) {
          setSnapshot(res.snapshot)
        } else if (res.error.code === 'store_error' || res.error.code === 'invalid_request') {
          showToast(res.error.message)
        }
        // not_found / already_ringing / not_ringing: adopt the next snapshot from main (no toast).
      } catch {
        showToast(ACTION_FALLBACK)
      } finally {
        actionLockRef.current = false
        setBusyActionId(null)
      }
    },
    [showToast]
  )

  const create = useCallback(async (text: string, defaultDurationMs?: number): Promise<CreateReminderResult> => {
    try {
      const res = await window.daycue.reminders.create(text, defaultDurationMs)
      if (res.ok) {
        setSnapshot(res.snapshot)
        setInitError(null)
      }
      return res
    } catch {
      return { ok: false, error: { code: 'store_error', message: STORE_ERROR_FALLBACK } }
    }
  }, [])

  const cancel = useCallback(
    (id: string): Promise<void> => performAction(id, (targetId) => window.daycue.reminders.cancel(targetId)),
    [performAction]
  )
  const complete = useCallback(
    (id: string): Promise<void> => performAction(id, (targetId) => window.daycue.reminders.complete(targetId)),
    [performAction]
  )
  const snooze = useCallback(
    (id: string): Promise<void> => performAction(id, (targetId) => window.daycue.reminders.snooze(targetId)),
    [performAction]
  )

  return {
    snapshot,
    ready: snapshot !== null,
    initError,
    busyActionId,
    toast,
    clearToast,
    create,
    cancel,
    complete,
    snooze
  }
}
