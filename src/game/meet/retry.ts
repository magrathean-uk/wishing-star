// Give a restarting room a moment to listen before its single automatic reconnect.
export function scheduleMeetRetry(current: () => boolean, retry: () => void, cancelled: () => void): () => void {
  const timer = setTimeout(() => {
    if (current()) retry();
    else cancelled();
  }, 1000);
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
