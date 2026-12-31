// Shared by server and client: no "use client" here.

/** YYYY-MM-DD in the given IANA time zone. Falls back to UTC for a zone the runtime doesn't know. */
export function todayIn(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
