/** Grenzen der Anmelde-Bremse (pure Logik, Zählung in session.ts). */
export const THROTTLE_WINDOW_MIN = 15;
export const MAX_FAILS_PER_ACCOUNT = 5;
export const MAX_FAILS_PER_IP = 30;

export function throttleState(failsForAccount: number, failsForIp: number) {
  return { blocked: failsForAccount >= MAX_FAILS_PER_ACCOUNT || failsForIp >= MAX_FAILS_PER_IP };
}
