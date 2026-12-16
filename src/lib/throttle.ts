/** Grenzen der Anmelde-Bremse (pure Logik, Zählung in session.ts). */
/** Adresse des Aufrufers aus X-Forwarded-For: der letzte Eintrag stammt vom eigenen Reverse Proxy, frühere sind frei wählbar. */
export const clientIp = (forwardedFor: string | null) => forwardedFor?.split(",").at(-1)?.trim() || null;

export const THROTTLE_WINDOW_MIN = 15;
export const MAX_FAILS_PER_ACCOUNT = 5;
export const MAX_FAILS_PER_IP = 30;

export function throttleState(failsForAccount: number, failsForIp: number) {
  return { blocked: failsForAccount >= MAX_FAILS_PER_ACCOUNT || failsForIp >= MAX_FAILS_PER_IP };
}
