/** Lightweight food pressure for the open-world travel loop. */
export class SurvivalSystem {
  private value = 100;
  private starvingTime = 0;

  get hunger() { return this.value; }

  load(value: number | undefined) {
    this.value = Number.isFinite(value) ? Math.max(0, Math.min(100, value!)) : 100;
    this.starvingTime = 0;
  }

  eat(nutrition: number) {
    if (!Number.isFinite(nutrition) || nutrition <= 0) return 0;
    const before = this.value;
    this.value = Math.min(100, this.value + nutrition);
    if (this.value > 0) this.starvingTime = 0;
    return this.value - before;
  }

  sleep(hours: number) {
    if (!Number.isFinite(hours) || hours <= 0) return;
    this.value = Math.max(0, this.value - hours * 1.1);
  }

  /** Hunger falls 1.1 points per game hour; starvation damage ticks every 12 real seconds. */
  update(realSeconds: number, realSecondsPerGameHour: number) {
    if (!Number.isFinite(realSeconds) || realSeconds <= 0 ||
      !Number.isFinite(realSecondsPerGameHour) || realSecondsPerGameHour <= 0) return 0;
    const dt = realSeconds;
    this.value = Math.max(0, this.value - dt / realSecondsPerGameHour * 1.1);
    if (this.value > 0) {
      this.starvingTime = 0;
      return 0;
    }
    this.starvingTime += dt;
    const damageTicks = Math.floor(this.starvingTime / 12);
    if (damageTicks > 0) this.starvingTime -= damageTicks * 12;
    return damageTicks;
  }
}
