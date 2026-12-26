import { describe, expect, it } from 'vitest'
import {
  VOICE_ERROR_CODES,
  VOICE_ERROR_MESSAGES,
  appendTranscript,
  isVoiceErrorCode,
  normalizeVoiceError,
  wouldExceedLimit
} from '../../src/shared/voice'

describe('voice error mapping', () => {
  it('has canonical messages for all 7 codes', () => {
    expect(VOICE_ERROR_CODES).toHaveLength(7)
    expect(VOICE_ERROR_CODES).toEqual(
      expect.arrayContaining(['no-audio', 'no-permission', 'unavailable', 'no-result', 'network', 'too-long', 'unknown'])
    )
    for (const code of VOICE_ERROR_CODES) {
      expect(VOICE_ERROR_MESSAGES[code].length).toBeGreaterThan(0)
      expect(normalizeVoiceError(code)).toEqual({ code, message: VOICE_ERROR_MESSAGES[code] })
    }
    expect(VOICE_ERROR_MESSAGES['no-audio']).toBe('没有检测到可用的麦克风，请检查设备后重试。')
    expect(VOICE_ERROR_MESSAGES['no-permission']).toBe('无法使用麦克风或语音识别，请在系统设置中允许 DayCue 访问。')
    expect(VOICE_ERROR_MESSAGES.unavailable).toBe('这台设备暂时无法使用语音输入，请直接输入。')
    expect(VOICE_ERROR_MESSAGES['no-result']).toBe('没有听到声音，再试一次，或直接输入。')
    expect(VOICE_ERROR_MESSAGES.network).toBe('语音服务暂时不可用，请直接输入。')
    expect(VOICE_ERROR_MESSAGES['too-long']).toBe('提醒内容最多 120 个字符，请缩短后再试。')
    expect(VOICE_ERROR_MESSAGES.unknown).toBe('语音输入出了点问题，请再试一次或直接输入。')
  })

  it('maps unknown/invalid codes to unknown safely', () => {
    for (const bad of ['weird', '', null, undefined, 42, {}]) {
      expect(isVoiceErrorCode(bad)).toBe(false)
      expect(normalizeVoiceError(bad)).toEqual({ code: 'unknown', message: VOICE_ERROR_MESSAGES.unknown })
    }
  })
})

describe('appendTranscript', () => {
  it('returns existing when addition is empty', () => {
    expect(appendTranscript('20 分钟后', '')).toBe('20 分钟后')
    expect(appendTranscript('20 分钟后', '   ')).toBe('20 分钟后')
    expect(appendTranscript('', '   ')).toBe('')
  })

  it('returns addition when existing is empty', () => {
    expect(appendTranscript('', '十分钟后关火')).toBe('十分钟后关火')
    expect(appendTranscript('', '  关火  ')).toBe('关火')
  })

  it('joins Chinese/Chinese and Chinese/digit directly', () => {
    expect(appendTranscript('20 分钟后', '关火')).toBe('20 分钟后关火')
    expect(appendTranscript('交周报', '十分钟后')).toBe('交周报十分钟后')
    expect(appendTranscript('明天', '8 点')).toBe('明天8 点')
    expect(appendTranscript('提醒我', '10 分钟后')).toBe('提醒我10 分钟后')
  })

  it('inserts exactly one space between ASCII words/numbers', () => {
    expect(appendTranscript('call mom', 'tomorrow')).toBe('call mom tomorrow')
    expect(appendTranscript('item', '42')).toBe('item 42')
    expect(appendTranscript('20', 'minutes')).toBe('20 minutes')
    expect(appendTranscript('call mom ', 'tomorrow')).toBe('call mom tomorrow')
  })

  it('keeps existing content untouched and never replaces draft', () => {
    const existing = '20 分钟后，'
    expect(appendTranscript(existing, '关火')).toBe('20 分钟后，关火')
    expect(existing).toBe('20 分钟后，')
  })
})

describe('wouldExceedLimit', () => {
  it('allows exactly 120 code points and rejects 121', () => {
    expect(wouldExceedLimit('关'.repeat(118), '关火', 120)).toBe(false)
    expect(wouldExceedLimit('关'.repeat(119), '关火', 120)).toBe(true)
    expect(wouldExceedLimit('a'.repeat(110), '关火', 120)).toBe(false)
    expect(wouldExceedLimit('a'.repeat(118), '关火', 120)).toBe(false)
    expect(wouldExceedLimit('a'.repeat(119), '关火', 120)).toBe(true)
  })

  it('uses code points for emoji', () => {
    expect(wouldExceedLimit('😀'.repeat(59), '😀', 60)).toBe(false)
    expect(wouldExceedLimit('😀'.repeat(60), '😀', 60)).toBe(true)
  })
})
