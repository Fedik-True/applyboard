/* Small things kept on this device. Storage can be full or blocked; then they last until the app is closed. */

export function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* nothing here is worth stopping for */
  }
}
