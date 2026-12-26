import type { VoiceErrorCode } from './types'

export const VOICE_ERROR_MESSAGES: Record<VoiceErrorCode, string> = {
  'no-audio': '没有检测到可用的麦克风，请检查设备后重试。',
  'no-permission': '无法使用麦克风或语音识别，请在系统设置中允许 DayCue 访问。',
  unavailable: '这台设备暂时无法使用语音输入，请直接输入。',
  'no-result': '没有听到声音，再试一次，或直接输入。',
  network: '语音服务暂时不可用，请直接输入。',
  'too-long': '提醒内容最多 120 个字符，请缩短后再试。',
  unknown: '语音输入出了点问题，请再试一次或直接输入。'
}

export const VOICE_ERROR_CODES = Object.keys(VOICE_ERROR_MESSAGES) as VoiceErrorCode[]

export function isVoiceErrorCode(code: unknown): code is VoiceErrorCode {
  return typeof code === 'string' && (VOICE_ERROR_CODES as string[]).includes(code)
}

export function normalizeVoiceError(code: unknown): { code: VoiceErrorCode; message: string } {
  const normalized: VoiceErrorCode = isVoiceErrorCode(code) ? code : 'unknown'
  return { code: normalized, message: VOICE_ERROR_MESSAGES[normalized] }
}

/**
 * Append a final transcript to the existing draft.
 * Chinese joins directly; ASCII letters/digits need a single separating space.
 */
export function appendTranscript(existing: string, addition: string): string {
  const add = (addition ?? '').trim()
  if (add.length === 0) return existing
  if (existing.length === 0) return add
  const last = existing[existing.length - 1] ?? ''
  const first = add[0] ?? ''
  if (/[A-Za-z0-9]/.test(last) && /[A-Za-z0-9]/.test(first)) return `${existing} ${add}`
  return `${existing}${add}`
}

/** True when existing + addition would exceed the configured input code-point limit. */
export function wouldExceedLimit(existing: string, addition: string, maxCodePoints: number): boolean {
  return [...appendTranscript(existing, addition)].length > maxCodePoints
}
