export type FixedUpdate = (stepSeconds: number) => void;
export type RenderFrame = (alpha: number, frameSeconds: number) => void;

/** Fixed-rate simulation with an interpolated render callback. */
export class GameLoop {
  private accumulator = 0;
  private lastTimestamp: number | undefined;
  private frameHandle = 0;
  private running = false;

  constructor(
    private readonly fixedUpdate: FixedUpdate,
    private readonly render: RenderFrame,
    readonly stepSeconds = 1 / 60,
    private readonly maxStepsPerFrame = 5,
    private readonly maxFrameSeconds = 0.25,
  ) {}

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = undefined;
    this.frameHandle = requestAnimationFrame(this.onFrame);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.frameHandle);
  }

  /** Exposed so fixed-step behavior can be smoke-tested without a browser. */
  advance(frameSeconds: number) {
    const delta = Math.min(Math.max(frameSeconds, 0), this.maxFrameSeconds);
    this.accumulator += delta;
    let steps = 0;
    while (this.accumulator >= this.stepSeconds && steps < this.maxStepsPerFrame) {
      this.fixedUpdate(this.stepSeconds);
      this.accumulator -= this.stepSeconds;
      steps++;
    }
    if (steps === this.maxStepsPerFrame && this.accumulator >= this.stepSeconds) {
      this.accumulator %= this.stepSeconds;
    }
    this.render(this.accumulator / this.stepSeconds, Math.max(0, frameSeconds));
  }

  private onFrame = (timestamp: number) => {
    if (!this.running) return;
    const delta = this.lastTimestamp === undefined ? 0 : (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    this.advance(delta);
    if (this.running) this.frameHandle = requestAnimationFrame(this.onFrame);
  };
}
