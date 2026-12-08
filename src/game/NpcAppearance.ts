/** One smooth blink in the final 180 ms of each character's idle cycle. */
export function npcEyeOpenness(seconds: number, interval: number) {
  const remaining = interval - seconds % interval;
  return remaining >= 0.18 ? 1 : 1 - Math.sin(Math.PI * (1 - remaining / 0.18));
}
