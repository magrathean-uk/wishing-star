/** How long to wait before each automatic rejoin: a room that crashed starts again after about 3 seconds. */
export const RETRY_MS = [1000, 3000, 6000];

// Give a restarting room a moment to listen before an automatic reconnect.
export function scheduleMeetRetry(
  current: () => boolean,
  retry: () => void,
  cancelled: () => void,
  wait = RETRY_MS[0],
): () => void {
  const timer = setTimeout(() => {
    if (current()) retry();
    else cancelled();
  }, wait);
  return () => clearTimeout(timer);
}

export function sameMeetSession(
  id: string,
  token: string,
  current: { id: string; token: string },
  stored: { id: string | null; token: string | null } | null,
  requireStored: boolean,
): boolean {
  return (
    current.id === id &&
    current.token === token &&
    (!requireStored || stored === null || (stored.id === id && stored.token === token))
  );
}
