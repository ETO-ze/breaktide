/** Use different thresholds for downscaling and recovery. Isolated slow
 * frames (loading a match or coming back from pause) are not a sample. */
export class Resolution {
  private frames = 0
  private seconds = 0
  private skip = 24
  private stable = 0
  private limit = 1
  private scale = 1

  reset(limit = this.limit) {
    this.limit = this.scale = limit
    this.frames = this.seconds = this.stable = 0
    this.skip = 24
  }
  update(dt: number): number | null {
    if (!(dt > 0.001 && dt <= 0.2)) return null
    if (this.skip > 0) {
      this.skip--
      return null
    }
    this.seconds += dt
    this.frames++
    if (this.seconds < 2.5) return null
    const fps = this.frames / this.seconds
    this.seconds = this.frames = 0
    const previous = this.scale
    this.stable = fps >= 44 ? Math.min(3, this.stable + 1) : 0
    if (fps < 26 && previous > 0.58) {
      this.scale = Math.max(0.57, previous * 0.86)
    } else if (this.stable === 3 && previous < this.limit) {
      this.scale = Math.min(this.limit, previous / 0.86)
      this.stable = 0
    }
    if (Math.abs(this.scale - previous) < 0.0001) return null
    return this.scale
  }
}
