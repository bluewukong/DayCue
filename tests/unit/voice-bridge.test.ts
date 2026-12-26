import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VoiceBridge, type ChildProcessLike, type SpawnLike } from '../../src/main/voice-bridge'
import type { VoiceEvent } from '../../src/shared/types'
import { VOICE_ERROR_MESSAGES } from '../../src/shared/voice'

class FakeChild extends EventEmitter {
  stdout = new EventEmitter()
  stderr = new EventEmitter()
  killed = false

  kill(): boolean {
    this.killed = true
    return true
  }

  emitLine(obj: unknown): void {
    this.stdout.emit('data', `${JSON.stringify(obj)}\n`)
  }

  emitRaw(text: string): void {
    this.stdout.emit('data', text)
  }
}

interface Harness {
  bridge: VoiceBridge
  events: VoiceEvent[]
  children: FakeChild[]
  spawnCalls: Array<{ command: string; args: string[] }>
}

function makeHarness(options: {
  platform?: NodeJS.Platform
  windowsScriptPath?: string | null
  macBinaryPath?: string | null
  fixture?: string | null
  fixtureAutoEndMs?: number
  spawnError?: Error
} = {}): Harness {
  const events: VoiceEvent[] = []
  const children: FakeChild[] = []
  const spawnCalls: Array<{ command: string; args: string[] }> = []
  const spawnImpl: SpawnLike = (command, args) => {
    spawnCalls.push({ command, args })
    if (options.spawnError) throw options.spawnError
    const child = new FakeChild()
    children.push(child)
    return child as unknown as ChildProcessLike
  }
  const bridge = new VoiceBridge({
    emit: (event) => events.push(event),
    platform: options.platform ?? 'win32',
    windowsScriptPath: options.windowsScriptPath ?? null,
    macBinaryPath: options.macBinaryPath ?? null,
    fixture: options.fixture ?? null,
    fixtureAutoEndMs: options.fixtureAutoEndMs ?? 80,
    spawnImpl,
    logger: { warn: () => undefined }
  })
  return { bridge, events, children, spawnCalls }
}

function terminals(events: VoiceEvent[]): VoiceEvent[] {
  return events.filter((e) => e.type === 'end' || e.type === 'error')
}

let dir: string
let scriptPath: string
let macBinaryPath: string
const originalEnv = { ...process.env }

beforeEach(() => {
  vi.useFakeTimers()
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daycue-voice-'))
  scriptPath = path.join(dir, 'windows-dictation.ps1')
  macBinaryPath = path.join(dir, 'daycue-dictation-macos')
  fs.writeFileSync(scriptPath, '# fake script')
  fs.writeFileSync(macBinaryPath, 'fake binary')
})

afterEach(() => {
  vi.useRealTimers()
  fs.rmSync(dir, { recursive: true, force: true })
  for (const key of Object.keys(process.env)) if (!(key in originalEnv)) delete process.env[key]
  Object.assign(process.env, originalEnv)
})

describe('VoiceBridge — mode detection', () => {
  it('returns none and unavailable error for unsupported platforms without fixture', () => {
    const h = makeHarness({ platform: 'linux' })
    expect(h.bridge.getMode()).toBe('none')
    expect(h.bridge.start()).toEqual({ ok: false, error: { code: 'unavailable', message: VOICE_ERROR_MESSAGES.unavailable } })
    expect(h.events).toEqual([])
    expect(h.spawnCalls).toEqual([])
  })

  it('returns windows only when the script exists on win32', () => {
    expect(makeHarness({ platform: 'win32', windowsScriptPath: null }).bridge.getMode()).toBe('none')
    expect(makeHarness({ platform: 'win32', windowsScriptPath: path.join(dir, 'missing.ps1') }).bridge.getMode()).toBe('none')
    expect(makeHarness({ platform: 'win32', windowsScriptPath: scriptPath }).bridge.getMode()).toBe('windows')
  })

  it('returns macos on darwin even when binary is missing, and start returns unavailable', () => {
    const missing = path.join(dir, 'missing-binary')
    const h = makeHarness({ platform: 'darwin', macBinaryPath: missing })
    expect(h.bridge.getMode()).toBe('macos')
    expect(h.bridge.start()).toEqual({ ok: false, error: { code: 'unavailable', message: VOICE_ERROR_MESSAGES.unavailable } })
    expect(h.events).toEqual([])
    expect(h.spawnCalls).toEqual([])
  })

  it('fixture sentinel reports windows mode on any platform', () => {
    const h = makeHarness({ platform: 'linux', fixture: '十分钟后关火' })
    expect(h.bridge.getMode()).toBe('windows')
  })
})

describe('VoiceBridge — fixture sessions', () => {
  it('emits ready, hypothesis, result, then end with exact fixture timing', () => {
    const h = makeHarness({ fixture: '十分钟后关火', fixtureAutoEndMs: 80 })
    expect(h.bridge.start()).toEqual({ ok: true, mode: 'windows' })
    vi.advanceTimersByTime(49)
    expect(h.events).toEqual([])
    vi.advanceTimersByTime(1)
    expect(h.events).toEqual([{ type: 'ready', mode: 'windows' }])
    vi.advanceTimersByTime(70)
    expect(h.events[1]).toEqual({ type: 'hypothesis', text: '十分钟后关火' })
    vi.advanceTimersByTime(130)
    expect(h.events[2]).toEqual({ type: 'result', text: '十分钟后关火', confidence: 1 })
    expect(terminals(h.events)).toHaveLength(0)
    vi.advanceTimersByTime(79)
    expect(terminals(h.events)).toHaveLength(0)
    vi.advanceTimersByTime(1)
    expect(h.events[3]).toEqual({ type: 'end' })
    expect(terminals(h.events)).toHaveLength(1)
    vi.advanceTimersByTime(60_000)
    expect(h.events).toHaveLength(4)
  })

  it('auto-end fires at 1.5s when the fixture auto-end is later, and late events are ignored', () => {
    const h = makeHarness({ fixture: '关火', fixtureAutoEndMs: 5000 })
    h.bridge.start()
    vi.advanceTimersByTime(250)
    expect(h.events.map((e) => e.type)).toEqual(['ready', 'hypothesis', 'result'])
    vi.advanceTimersByTime(1499)
    expect(terminals(h.events)).toHaveLength(0)
    vi.advanceTimersByTime(1)
    expect(h.events[h.events.length - 1]).toEqual({ type: 'end' })
    vi.advanceTimersByTime(10_000)
    expect(terminals(h.events)).toHaveLength(1)
    expect(h.events).toHaveLength(4)
  })

  it('maps !code fixtures to canonical terminal errors and never emits end', () => {
    const h = makeHarness({ fixture: '!no-audio|ignored diagnostic' })
    expect(h.bridge.start().ok).toBe(true)
    vi.advanceTimersByTime(120)
    expect(h.events).toEqual([
      { type: 'ready', mode: 'windows' },
      { type: 'error', code: 'no-audio', message: VOICE_ERROR_MESSAGES['no-audio'] }
    ])
    vi.advanceTimersByTime(20_000)
    expect(terminals(h.events)).toHaveLength(1)
    expect(h.events.some((e) => e.type === 'end')).toBe(false)
  })

  it('maps unknown fixture error codes to unknown', () => {
    const h = makeHarness({ fixture: '!weird-code' })
    h.bridge.start()
    vi.advanceTimersByTime(120)
    expect(h.events[1]).toEqual({ type: 'error', code: 'unknown', message: VOICE_ERROR_MESSAGES.unknown })
  })

  it('supports manual stop with exactly one end and ignores later timers', () => {
    const h = makeHarness({ fixture: '关火', fixtureAutoEndMs: 5000 })
    h.bridge.start()
    vi.advanceTimersByTime(100)
    expect(h.events).toEqual([{ type: 'ready', mode: 'windows' }])
    expect(h.bridge.stop()).toEqual({ ok: true })
    expect(h.events[h.events.length - 1]).toEqual({ type: 'end' })
    const count = h.events.length
    vi.advanceTimersByTime(30_000)
    expect(h.events).toHaveLength(count)
    expect(h.bridge.stop()).toEqual({ ok: true })
    expect(h.events).toHaveLength(count)
    expect(terminals(h.events)).toHaveLength(1)
  })

  it('terminates the previous session with end when a new start arrives', () => {
    const h = makeHarness({ fixture: '关火', fixtureAutoEndMs: 5000 })
    h.bridge.start()
    vi.advanceTimersByTime(100)
    expect(h.events.map((e) => e.type)).toEqual(['ready'])
    h.bridge.start()
    expect(h.events.map((e) => e.type)).toEqual(['ready', 'end'])
    vi.advanceTimersByTime(50)
    expect(h.events.map((e) => e.type)).toEqual(['ready', 'end', 'ready'])
    vi.advanceTimersByTime(200)
    expect(h.events.map((e) => e.type)).toEqual(['ready', 'end', 'ready', 'hypothesis', 'result'])
  })
})

describe('VoiceBridge — real helper process protocol (fake child)', () => {
  it('spawns powershell with the script path and forwards JSON lines (buffered chunks)', () => {
    const h = makeHarness({ platform: 'win32', windowsScriptPath: scriptPath })
    const res = h.bridge.start()
    expect(res).toEqual({ ok: true, mode: 'windows' })
    expect(h.spawnCalls).toHaveLength(1)
    const call = h.spawnCalls[0]!
    expect(call.command).toBe('powershell.exe')
    expect(call.args).toEqual(
      expect.arrayContaining(['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath])
    )
    const child = h.children[0]!
    child.emitRaw('{"type":"rea')
    expect(h.events).toEqual([])
    child.emitRaw('dy","locale":"zh-CN"}\n{"type":"hypothesis","text":"关火"}\n')
    expect(h.events).toEqual([
      { type: 'ready', mode: 'windows' },
      { type: 'hypothesis', text: '关火' }
    ])
  })

  it('times out after 15s without any result even if hypotheses arrived; kills child and emits only one error', () => {
    const h = makeHarness({ platform: 'win32', windowsScriptPath: scriptPath })
    h.bridge.start()
    const child = h.children[0]!
    vi.advanceTimersByTime(100)
    child.emitLine({ type: 'ready' })
    vi.advanceTimersByTime(13_800)
    child.emitLine({ type: 'hypothesis', text: '十分钟后' })
    vi.advanceTimersByTime(1099)
    expect(h.events.map((e) => e.type)).toEqual(['ready', 'hypothesis'])
    vi.advanceTimersByTime(1)
    expect(h.events[h.events.length - 1]).toEqual({
      type: 'error',
      code: 'no-result',
      message: VOICE_ERROR_MESSAGES['no-result']
    })
    expect(child.killed).toBe(true)
    expect(terminals(h.events)).toHaveLength(1)
    child.emitLine({ type: 'result', text: '关火' }) // late after timeout
    child.emit('close')
    vi.advanceTimersByTime(20_000)
    expect(h.events).toHaveLength(3)
    expect(h.events.some((e) => e.type === 'end')).toBe(false)
  })

  it('auto-ends 1.5s after the first result and resets on any new hypothesis/result activity', () => {
    const h = makeHarness({ platform: 'win32', windowsScriptPath: scriptPath })
    h.bridge.start()
    const child = h.children[0]!
    vi.advanceTimersByTime(100)
    child.emitLine({ type: 'ready' })
    vi.advanceTimersByTime(900)
    child.emitLine({ type: 'hypothesis', text: '十分钟后' })
    vi.advanceTimersByTime(500)
    child.emitLine({ type: 'result', text: '十分钟后' })
    expect(h.events.map((e) => e.type)).toEqual(['ready', 'hypothesis', 'result'])
    vi.advanceTimersByTime(1000)
    child.emitLine({ type: 'hypothesis', text: '关火' })
    vi.advanceTimersByTime(1000)
    child.emitLine({ type: 'result', text: '关火', confidence: 0.9 })
    vi.advanceTimersByTime(1499)
    expect(terminals(h.events)).toHaveLength(0)
    vi.advanceTimersByTime(1)
    expect(h.events[h.events.length - 1]).toEqual({ type: 'end' })
    expect(child.killed).toBe(true)
    expect(terminals(h.events)).toHaveLength(1)
    expect(h.events.filter((e) => e.type === 'result')).toEqual([
      { type: 'result', text: '十分钟后' },
      { type: 'result', text: '关火', confidence: 0.9 }
    ])
  })

  it('manual stop kills the child and emits exactly one end', () => {
    const h = makeHarness({ platform: 'win32', windowsScriptPath: scriptPath })
    h.bridge.start()
    const child = h.children[0]!
    child.emitLine({ type: 'ready' })
    h.bridge.stop()
    expect(child.killed).toBe(true)
    expect(h.events[h.events.length - 1]).toEqual({ type: 'end' })
    child.emitLine({ type: 'result', text: '迟到' })
    child.emit('close')
    expect(terminals(h.events)).toHaveLength(1)
    expect(h.events.some((e) => e.type === 'result')).toBe(false)
  })

  it('helper error lines terminate with canonical errors and kill the child', () => {
    const h = makeHarness({ platform: 'win32', windowsScriptPath: scriptPath })
    h.bridge.start()
    const child = h.children[0]!
    child.emitLine({ type: 'ready' })
    child.emitLine({ type: 'error', code: 'no-audio', message: 'raw platform text' })
    expect(h.events[h.events.length - 1]).toEqual({
      type: 'error',
      code: 'no-audio',
      message: VOICE_ERROR_MESSAGES['no-audio']
    })
    expect(child.killed).toBe(true)
    child.emit('close')
    expect(terminals(h.events)).toHaveLength(1)
  })

  it('child close without terminal emits unavailable once; spawn errors return unavailable', () => {
    const h = makeHarness({ platform: 'win32', windowsScriptPath: scriptPath })
    h.bridge.start()
    const child = h.children[0]!
    child.emitLine({ type: 'ready' })
    child.emit('close')
    expect(h.events[h.events.length - 1]).toEqual({
      type: 'error',
      code: 'unavailable',
      message: VOICE_ERROR_MESSAGES.unavailable
    })
    const count = h.events.length
    vi.advanceTimersByTime(20_000)
    child.emit('error', new Error('late'))
    expect(h.events).toHaveLength(count)

    const failed = makeHarness({ platform: 'win32', windowsScriptPath: scriptPath, spawnError: new Error('ENOENT') })
    expect(failed.bridge.start()).toEqual({
      ok: false,
      error: { code: 'unavailable', message: VOICE_ERROR_MESSAGES.unavailable }
    })
    expect(failed.events).toEqual([])
  })

  it('ignores malformed/empty helper stdout lines', () => {
    const h = makeHarness({ platform: 'win32', windowsScriptPath: scriptPath })
    h.bridge.start()
    const child = h.children[0]!
    child.emitRaw('not json\n\n[1,2]\n{"type":42}\n{"type":"hypothesis","text":"  "}\n')
    expect(h.events).toEqual([])
    child.emitLine({ type: 'ready' })
    expect(h.events).toEqual([{ type: 'ready', mode: 'windows' }])
  })

  it('spawns the packaged mac binary on darwin and reports macos ready/end mode', () => {
    const h = makeHarness({ platform: 'darwin', macBinaryPath })
    expect(h.bridge.start()).toEqual({ ok: true, mode: 'macos' })
    expect(h.spawnCalls[0]?.command).toBe(macBinaryPath)
    const child = h.children[0]!
    child.emitLine({ type: 'ready', locale: 'zh-CN' })
    expect(h.events).toEqual([{ type: 'ready', mode: 'macos' }])
    child.emitLine({ type: 'result', text: '十分钟后关火' })
    vi.advanceTimersByTime(1500)
    expect(h.events[h.events.length - 1]).toEqual({ type: 'end' })
    expect(child.killed).toBe(true)
  })
})

describe('VoiceBridge — environment fixture defaults', () => {
  it('uses fixture env only when DAYCUE_E2E=1 and ignores it otherwise', () => {
    const h1 = new VoiceBridge({
      emit: () => undefined,
      platform: 'linux',
      fixture: undefined,
      logger: { warn: () => undefined }
    })
    expect(h1.getMode()).toBe('none')
    process.env['DAYCUE_E2E'] = '1'
    process.env['DAYCUE_VOICE_FIXTURE'] = '关火'
    const events: VoiceEvent[] = []
    const h2 = new VoiceBridge({
      emit: (e) => events.push(e),
      platform: 'linux',
      fixture: undefined,
      fixtureAutoEndMs: undefined,
      logger: { warn: () => undefined }
    })
    expect(h2.getMode()).toBe('windows')
    h2.start()
    vi.advanceTimersByTime(330)
    expect(events.map((e) => e.type)).toEqual(['ready', 'hypothesis', 'result', 'end'])
  })
})
