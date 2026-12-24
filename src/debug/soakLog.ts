// The stress test's running log: a ring of lines kept in the test's own storage, and posted to the web server's access
// log as it grows, as the query of a HEAD request. A page which crashed or restarted sends what it had not sent.

export interface Log {
  /** tells one run from another in the server's log */
  id: string;
  next: number;
  /** the number of the last line the server has */
  sent: number;
  lines: [number, string][];
}

export const KEPT_LINES = 1500;
/** characters of one request's lines: well inside what the web server takes in an address once encoded */
export const BATCH = 1500;

export const newLog = (id: string): Log => ({ id, next: 1, sent: 0, lines: [] });

export function add(log: Log, text: string): void {
  log.lines.push([log.next++, text.slice(0, 400)]);
  if (log.lines.length > KEPT_LINES) log.lines.splice(0, log.lines.length - KEPT_LINES);
}

/** The next lines the server has not had, as one text, and the number of the last of them. */
export function batch(log: Log, max = BATCH): { upto: number; text: string } | null {
  let text = '';
  let upto = 0;
  for (const [n, line] of log.lines) {
    if (n <= log.sent) continue;
    const next = `${n} ${line}`;
    if (text && text.length + next.length + 1 > max) break;
    text += text ? `~${next}` : next;
    upto = n;
  }
  return upto ? { upto, text } : null;
}

export const logText = (log: Log): string => log.lines.map(([n, line]) => `${n} ${line}`).join('\n');
