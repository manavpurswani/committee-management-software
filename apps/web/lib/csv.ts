/**
 * One CSV cell. Text that a spreadsheet would run as a formula (it starts with
 * = + - @, a tab or a carriage return) gets a leading apostrophe, so a display
 * name like "=HYPERLINK(...)" stays text on the chair's laptop (OWASP CSV
 * injection). Real numbers are left alone.
 */
export function csvEscape(value: string | number): string {
  let str = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

/** A whole file. Starts with a byte-order mark so Excel reads accents (Perú, Côte d'Ivoire) as UTF-8. */
export function toCsv(header: string[], rows: (string | number)[][]): string {
  return "\uFEFF" + [header, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");
}
