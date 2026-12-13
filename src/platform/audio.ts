import type { Cue } from '../game/simulation'
type Tone = [number, number, number, number, OscillatorType?, number?]
const cues: Record<Cue, Tone[]> = {
  beam: [[326, 124, 0.135, 0.044, 'triangle']],
  click: [[660, 430, 0.07, 0.075, 'triangle']],
  pickup: [
    [690, 840, 0.115, 0.13],
    [1060, 1450, 0.19, 0.105, 'sine', 0.08],
  ],
  ability: [
    [280, 1290, 0.55, 0.082],
    [1380, 1280, 0.33, 0.072, 'sine', 0.3],
  ],
  heal: [
    [443, 574, 0.24, 0.082],
    [760, 924, 0.31, 0.083, 'sine', 0.09],
  ],
  pulse: [
    [480, 91, 0.158, 0.21, 'triangle'],
    [982, 182, 0.105, 0.074, 'sine'],
    [134, 49, 0.19, 0.14],
  ],
  charge: [
    [116, 486, 0.45, 0.084, 'triangle'],
    [186, 690, 0.44, 0.06, 'triangle', 0.87],
  ],
  ready: [
    [1180, 1220, 0.12, 0.058],
    [1540, 1630, 0.12, 0.049, 'sine', 0.08],
  ],
  hit: [[1350, 660, 0.066, 0.079, 'triangle']],
  destroy: [
    [186, 26, 0.44, 0.28, 'triangle'],
    [95, 42, 0.32, 0.125, 'sine', 0.05],
  ],
  hurt: [
    [185, 56, 0.32, 0.23, 'triangle'],
    [280, 130, 0.11, 0.16, 'triangle'],
  ],
  danger: [
    [420, 380, 0.12, 0.13, 'triangle'],
    [420, 380, 0.12, 0.12, 'triangle', 0.18],
  ],
  walk: [[115, 45, 0.09, 0.09]],
  extract: [
    [330, 330, 0.62, 0.105],
    [493, 493, 0.65, 0.1, 'triangle', 0.14],
    [660, 660, 0.79, 0.12, 'sine', 0.25],
    [988, 988, 0.73, 0.075, 'sine', 0.45],
  ],
  lost: [
    [320, 279, 0.52, 0.14, 'triangle'],
    [220, 147, 0.9, 0.12, 'sine', 0.2],
  ],
  drop: [[678, 340, 0.23, 0.067]],
  beacon: [[923, 940, 0.16, 0.091]],
  tick: [[991, 1220, 0.13, 0.08, 'triangle']],
}
export class Sound {
  private context?: AudioContext
  private master?: GainNode
  private noise?: AudioBuffer
  private wind?: GainNode
  private priorBeam = 0
  enabled = true
  init() {
    if (!this.enabled) return
    try {
      if (!this.context) {
        const ctx = (this.context = new AudioContext())
        this.master = ctx.createGain()
        this.master.gain.value = 0.57
        this.master.connect(ctx.destination)
        const noise = (this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate))
        const data = noise.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
        const source = ctx.createBufferSource()
        source.buffer = noise
        source.loop = true
        const filter = ctx.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.value = 440
        this.wind = ctx.createGain()
        this.wind.gain.value = 0
        source.connect(filter).connect(this.wind).connect(this.master)
        source.start()
      }
      if (this.context.state === 'suspended') this.context.resume().catch(() => {})
    } catch {
      /* The game also works with sound blocked. */
    }
  }
  ambience(playing: boolean) {
    if (this.context && this.wind)
      this.wind.gain.setTargetAtTime(playing ? 0.093 : 0, this.context.currentTime, 0.28)
  }
  set(enabled: boolean) {
    this.enabled = enabled
    if (enabled) this.init()
    if (this.master && this.context)
      this.master.gain.setTargetAtTime(enabled ? 0.57 : 0, this.context.currentTime, 0.015)
  }
  play(cue: Cue) {
    const ctx = this.context
    if (!this.enabled || !ctx || !this.master || ctx.state !== 'running') return
    const start = ctx.currentTime
    if (cue === 'beam') {
      if (this.priorBeam > start) return
      this.priorBeam = start + 0.07
    }
    for (const [from, to, duration, volume, type = 'sine', delay = 0] of cues[cue]) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain(),
        t = start + delay
      osc.type = type
      osc.frequency.setValueAtTime(from, t)
      osc.frequency.exponentialRampToValueAtTime(to, t + duration)
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.linearRampToValueAtTime(volume, t + 0.006)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
      osc.connect(gain).connect(this.master)
      osc.start(t)
      osc.stop(t + duration + 0.01)
    }
    const ns: Partial<Record<Cue, [number, number, number]>> = {
      walk: [490, 0.14, 0.19],
      pulse: [2900, 0.115, 0.1],
      hurt: [950, 0.285, 0.22],
      destroy: [1200, 0.67, 0.32],
      charge: [1890, 0.26, 0.079],
    }
    const cfg = ns[cue]
    if (cfg && this.noise) {
      const [freq, duration, amp] = cfg,
        src = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain()
      src.buffer = this.noise
      filter.type = 'lowpass'
      filter.frequency.value = freq
      gain.gain.setValueAtTime(amp, start)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      src.connect(filter).connect(gain).connect(this.master)
      src.start(start, Math.random() * 2)
      src.stop(start + duration + 0.01)
    }
  }
}
