import { spawn } from 'node:child_process'
import fs from 'node:fs'
import {
  VOICE_NO_FINAL_TIMEOUT_MS,
  VOICE_SILENCE_AUTO_END_MS
} from '../shared/constants'
import type { VoiceEvent, VoiceMode, VoiceStartResult } from '../shared/types'
import { normalizeVoiceError } from '../shared/voice'
import { getVoiceFixture, getVoiceFixtureAutoEndMs } from './platform'

export interface ChildProcessLike {
  stdout: { on(event: 'data', listener: (chunk: Buffer | string) => void): unknown; setEncoding?(enc: string): void } | null
  stderr?: { on(event: 'data', listener: (chunk: Buffer | string) => void): unknown } | null
  on(event: string, listener: (...args: unknown[]) => void): unknown
  kill(): boolean
}

export type SpawnLike = (
  command: string,
  args: string[],
  options: Record<string, unknown>
) => ChildProcessLike

export interface VoiceBridgeOptions {
  emit: (event: VoiceEvent) => void
  platform?: NodeJS.Platform
  windowsScriptPath?: string | null
  macBinaryPath?: string | null
  fixture?: string | null
  fixtureAutoEndMs?: number
  spawnImpl?: SpawnLike
  logger?: { warn(message: string): void }
}

interface Session {
  id: number
  mode: 'windows' | 'macos'
  fixture: boolean
  child: ChildProcessLike | null
  fixtureTimers: Array<ReturnType<typeof setTimeout>>
  stdoutBuffer: string
  noFinalTimer: ReturnType<typeof setTimeout> | null
  autoEndTimer: ReturnType<typeof setTimeout> | null
  hasFinal: boolean
  terminal: boolean
}

/**
 * Main-process authority for voice sessions.
 * Guarantees exactly one terminal event per session (`end` or `error`) and
 * enforces the 1.5s post-result silence auto-end + 15s no-final-result timeout.
 */
export class VoiceBridge {
  private readonly emitEvent: (event: VoiceEvent) => void
  private readonly platform: NodeJS.Platform
  private readonly windowsScriptPath: string | null
  private readonly macBinaryPath: string | null
  private readonly fixture: string | null
  private readonly fixtureAutoEndMs: number
  private readonly spawnImpl: SpawnLike
  private readonly logger: { warn(message: string): void }
  private session: Session | null = null
  private nextSessionId = 1

  constructor(options: VoiceBridgeOptions) {
    this.emitEvent = options.emit
    this.platform = options.platform ?? process.platform
    this.windowsScriptPath = options.windowsScriptPath ?? null
    this.macBinaryPath = options.macBinaryPath ?? null
    this.fixture = options.fixture !== undefined ? options.fixture : getVoiceFixture()
    this.fixtureAutoEndMs = options.fixtureAutoEndMs ?? getVoiceFixtureAutoEndMs()
    this.spawnImpl = options.spawnImpl ?? (spawn as unknown as SpawnLike)
    this.logger = options.logger ?? console
  }

  getMode(): VoiceMode {
    if (this.fixture !== null) return 'windows' // fixture sentinel: renderer uses the real voice UI state machine
    if (this.platform === 'win32') {
      return this.windowsScriptPath && fs.existsSync(this.windowsScriptPath) ? 'windows' : 'none'
    }
    if (this.platform === 'darwin') return 'macos'
    return 'none'
  }

  start(): VoiceStartResult {
    if (this.session) this.finish(this.session, { type: 'end' })

    const mode = this.getMode()
    if (mode === 'none') {
      const err = normalizeVoiceError('unavailable')
      return { ok: false, error: err }
    }

    const id = this.nextSessionId
    this.nextSessionId += 1

    if (this.fixture !== null) {
      const session = this.makeSession(id, 'windows', true, null)
      this.session = session
      this.startNoFinalTimer(session)
      this.startFixture(session, this.fixture)
      return { ok: true, mode: 'windows' }
    }

    if (mode === 'windows') {
      const script = this.windowsScriptPath
      if (!script || !fs.existsSync(script)) {
        return { ok: false, error: normalizeVoiceError('unavailable') }
      }
      let child: ChildProcessLike
      try {
        child = this.spawnImpl(
          'powershell.exe',
          ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
          { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
        )
      } catch {
        return { ok: false, error: normalizeVoiceError('unavailable') }
      }
      const session = this.makeSession(id, 'windows', false, child)
      this.session = session
      this.attachChild(session)
      this.startNoFinalTimer(session)
      return { ok: true, mode: 'windows' }
    }

    const binary = this.macBinaryPath
    if (!binary || !fs.existsSync(binary)) {
      return { ok: false, error: normalizeVoiceError('unavailable') }
    }
    let child: ChildProcessLike
    try {
      child = this.spawnImpl(binary, [], { stdio: ['ignore', 'pipe', 'pipe'] })
    } catch {
      return { ok: false, error: normalizeVoiceError('unavailable') }
    }
    const session = this.makeSession(id, 'macos', false, child)
    this.session = session
    this.attachChild(session)
    this.startNoFinalTimer(session)
    return { ok: true, mode: 'macos' }
  }

  stop(): { ok: true } {
    if (this.session) this.finish(this.session, { type: 'end' })
    return { ok: true }
  }

  dispose(): void {
    if (this.session) this.finish(this.session, { type: 'end' })
  }

  private makeSession(
    id: number,
    mode: 'windows' | 'macos',
    fixture: boolean,
    child: ChildProcessLike | null
  ): Session {
    return {
      id,
      mode,
      fixture,
      child,
      fixtureTimers: [],
      stdoutBuffer: '',
      noFinalTimer: null,
      autoEndTimer: null,
      hasFinal: false,
      terminal: false
    }
  }

  private startFixture(session: Session, fixture: string): void {
    const schedule = (delayMs: number, fn: () => void): void => {
      const handle = setTimeout(() => {
        if (session !== this.session || session.terminal) return
        fn()
      }, delayMs)
      session.fixtureTimers.push(handle)
    }

    schedule(50, () => this.handleHelperEvent(session, { type: 'ready' }))
    if (fixture.startsWith('!')) {
      const code = fixture.slice(1).split('|')[0]?.trim() ?? ''
      schedule(120, () => this.handleHelperEvent(session, { type: 'error', code }))
      return
    }
    schedule(120, () => this.handleHelperEvent(session, { type: 'hypothesis', text: fixture }))
    schedule(250, () => this.handleHelperEvent(session, { type: 'result', text: fixture, confidence: 1 }))
    schedule(250 + this.fixtureAutoEndMs, () => {
      if (session === this.session && !session.terminal) this.finish(session, { type: 'end' })
    })
  }

  private attachChild(session: Session): void {
    const child = session.child
    if (!child) return
    try {
      child.stdout?.setEncoding?.('utf8')
    } catch {
      // ignore
    }
    child.stdout?.on('data', (chunk: Buffer | string) => {
      if (session !== this.session || session.terminal) return
      const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8')
      session.stdoutBuffer += text
      let newlineIndex = session.stdoutBuffer.indexOf('\n')
      while (newlineIndex >= 0) {
        const line = session.stdoutBuffer.slice(0, newlineIndex).trim()
        session.stdoutBuffer = session.stdoutBuffer.slice(newlineIndex + 1)
        if (line.length > 0) this.parseHelperLine(session, line)
        newlineIndex = session.stdoutBuffer.indexOf('\n')
      }
    })
    child.stderr?.on('data', () => {
      // Diagnostics only; never surface raw stderr to the UI or logs with user text.
    })
    child.on('error', () => {
      if (session === this.session && !session.terminal) {
        this.finish(session, { type: 'error', ...normalizeVoiceError('unavailable') })
      }
    })
    child.on('close', () => {
      if (session === this.session && !session.terminal) {
        // Process ended without a terminal event from the helper.
        this.finish(session, { type: 'error', ...normalizeVoiceError('unavailable') })
      }
    })
  }

  private parseHelperLine(session: Session, line: string): void {
    let parsed: unknown
    try {
      parsed = JSON.parse(line)
    } catch {
      return
    }
    if (typeof parsed !== 'object' || parsed === null) return
    const obj = parsed as Record<string, unknown>
    if (typeof obj['type'] !== 'string') return
    this.handleHelperEvent(session, obj)
  }

  private handleHelperEvent(session: Session, raw: Record<string, unknown>): void {
    if (session !== this.session || session.terminal) return
    const type = raw['type']
    if (type === 'ready') {
      this.emitSafe({ type: 'ready', mode: session.mode })
      return
    }
    if (type === 'hypothesis') {
      const text = typeof raw['text'] === 'string' ? raw['text'].trim() : ''
      if (text.length === 0) return
      if (session.hasFinal) this.resetAutoEndTimer(session)
      this.emitSafe({ type: 'hypothesis', text })
      return
    }
    if (type === 'result') {
      const text = typeof raw['text'] === 'string' ? raw['text'].trim() : ''
      if (text.length === 0) return
      session.hasFinal = true
      this.clearNoFinalTimer(session)
      this.resetAutoEndTimer(session)
      const confidence = raw['confidence']
      if (typeof confidence === 'number' && Number.isFinite(confidence)) {
        this.emitSafe({ type: 'result', text, confidence })
      } else {
        this.emitSafe({ type: 'result', text })
      }
      return
    }
    if (type === 'error') {
      const normalized = normalizeVoiceError(raw['code'])
      this.finish(session, { type: 'error', ...normalized })
    }
  }

  private startNoFinalTimer(session: Session): void {
    session.noFinalTimer = setTimeout(() => {
      if (session !== this.session || session.terminal) return
      this.finish(session, { type: 'error', ...normalizeVoiceError('no-result') })
    }, VOICE_NO_FINAL_TIMEOUT_MS)
  }

  private clearNoFinalTimer(session: Session): void {
    if (session.noFinalTimer) {
      clearTimeout(session.noFinalTimer)
      session.noFinalTimer = null
    }
  }

  private resetAutoEndTimer(session: Session): void {
    if (session.autoEndTimer) clearTimeout(session.autoEndTimer)
    session.autoEndTimer = setTimeout(() => {
      session.autoEndTimer = null
      if (session !== this.session || session.terminal) return
      this.finish(session, { type: 'end' })
    }, VOICE_SILENCE_AUTO_END_MS)
  }

  private finish(session: Session, terminalEvent: VoiceEvent): void {
    if (session.terminal) return
    session.terminal = true
    this.clearNoFinalTimer(session)
    if (session.autoEndTimer) {
      clearTimeout(session.autoEndTimer)
      session.autoEndTimer = null
    }
    for (const timer of session.fixtureTimers) clearTimeout(timer)
    session.fixtureTimers = []
    const child = session.child
    session.child = null
    if (child) {
      try {
        child.kill()
      } catch {
        // ignore kill failures
      }
    }
    if (this.session === session) this.session = null
    this.emitSafe(terminalEvent)
  }

  private emitSafe(event: VoiceEvent): void {
    try {
      this.emitEvent(event)
    } catch {
      this.logger.warn('[voice] Failed to forward a voice event.')
    }
  }
}
