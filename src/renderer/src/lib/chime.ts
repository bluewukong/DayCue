import { CHIME_LOOP_MS } from '../../../shared/constants'

const PARTIALS: Array<[number, number]> = [
  [1318.5, 0.55],
  [1975.5, 0.3],
  [2637, 0.18]
]
const STRIKE_GAP_S = 0.26
const STRIKE_COUNT = 3
const MASTER_GAIN = 0.12

/**
 * Synthesized gentle kitchen-timer bell (three strikes, then loop every 4s).
 * A fresh master gain is created per start so stopping truly silences all
 * scheduled partials; repeated start calls are idempotent.
 */
export class ChimePlayer {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private loopTimer: number | null = null
  private playing = false

  start(): void {
    if (this.playing) return
    try {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return
      if (!this.ctx) this.ctx = new Ctor()
      const ctx = this.ctx
      void ctx.resume().catch(() => undefined)
      const master = ctx.createGain()
      master.gain.value = MASTER_GAIN
      master.connect(ctx.destination)
      this.master = master
      this.playing = true
      this.scheduleLoop()
    } catch {
      this.playing = false
      this.master = null
    }
  }

  stop(): void {
    this.playing = false
    if (this.loopTimer !== null) {
      window.clearTimeout(this.loopTimer)
      this.loopTimer = null
    }
    const master = this.master
    const ctx = this.ctx
    this.master = null
    if (!master || !ctx) return
    try {
      const now = ctx.currentTime
      const gain = master.gain
      gain.cancelScheduledValues(now)
      gain.setTargetAtTime(0.0001, now, 0.01)
      window.setTimeout(() => {
        try {
          master.disconnect()
        } catch {
          // ignore
        }
      }, 120)
    } catch {
      try {
        master.disconnect()
      } catch {
        // ignore
      }
    }
  }

  private scheduleLoop(): void {
    if (!this.playing) return
    this.scheduleStrikes()
    this.loopTimer = window.setTimeout(() => {
      this.loopTimer = null
      this.scheduleLoop()
    }, CHIME_LOOP_MS)
  }

  private scheduleStrikes(): void {
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    try {
      const t0 = ctx.currentTime + 0.02
      for (let strike = 0; strike < STRIKE_COUNT; strike += 1) {
        const t = t0 + strike * STRIKE_GAP_S
        for (const [freq, mul] of PARTIALS) {
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.value = freq
          gain.gain.setValueAtTime(0, t)
          gain.gain.linearRampToValueAtTime(mul, t + 0.008)
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.3)
          osc.connect(gain)
          gain.connect(master)
          osc.start(t)
          osc.stop(t + 1.35)
        }
      }
    } catch {
      // Audio output problems must never break the ringing UI.
    }
  }
}
