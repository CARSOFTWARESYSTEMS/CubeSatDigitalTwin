// The one clock of the film. Pictures, captions and labels read `t`; while a narration plays, the clock follows the
// sound, so nothing can drift apart. It moves only when asked, and only once per refresh of the screen.
export class FilmClock {
  /** Time within the scene, s. */
  t = 0;
  playing = true;
  /** The narration of this scene while it should be heard, and the scene time of its first sample. */
  voice: { el: HTMLMediaElement; lead: number } | null = null;
  /** While the narration of this scene is still loading: the scene time of its first word, at which the picture waits. */
  hold: number | null = null;
  private last = -1;

  /** Advances to the refresh at `now` (ms); a second call for the same refresh changes nothing. */
  advance(now: number): number {
    if (this.last < 0 || now < this.last) this.last = now;
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (!this.playing || dt === 0) return this.t;
    const v = this.voice;
    if (!v && this.hold !== null && this.t + dt >= this.hold) return (this.t = Math.max(this.t, this.hold));
    if (v && this.t + dt >= v.lead && !v.el.ended) {
      const el = v.el;
      if (el.paused) { void el.play().catch((e: unknown) => { if (this.voice === v && (e as Error | null)?.name !== "AbortError") this.voice = null; }); }
      // Nothing to hear yet (still loading): the picture waits for the voice rather than running ahead of it.
      if (el.readyState < 3) { this.t = Math.min(this.t + dt, v.lead + el.currentTime); return this.t; }
      const drift = v.lead + el.currentTime - this.t;
      this.t = Math.abs(drift) > 0.3 ? v.lead + el.currentTime : this.t + dt * (1 + Math.max(-0.2, Math.min(0.2, drift * 1.5)));
      return this.t;
    }
    return (this.t += dt);
  }
  seek(t: number) {
    this.t = Math.max(0, t);
    const v = this.voice; if (v) { const s = this.t - v.lead; if (s < 0) { v.el.pause(); v.el.currentTime = 0; } else if (Number.isFinite(v.el.duration) && s < v.el.duration) v.el.currentTime = s; }
  }
  play() { this.playing = true; this.last = -1; }
  pause() { this.playing = false; this.voice?.el.pause(); }
}
