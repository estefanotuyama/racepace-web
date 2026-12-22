const KEY = 'racepace-welcomed'

/** Whether this browser has had the welcome. A browser that keeps nothing is never asked twice. */
export function wasWelcomed(): boolean {
  try {
    return localStorage.getItem(KEY) !== null
  } catch {
    // Storage can be switched off. Then nothing could remember a "no", so nothing is asked.
    return true
  }
}

export function rememberWelcome(): void {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    // Nothing to do: wasWelcomed already says yes.
  }
}
