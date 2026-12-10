/**
 * One CSV cell. Quotes are doubled, and a cell that starts with = + - @ (or a tab or return) gets a
 * leading apostrophe so a spreadsheet shows it as text rather than running it as a formula. Agency
 * names and references are typed by outsiders, so they must never be trusted as formulas.
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const csvRow = (cells: (string | number | null | undefined)[]): string => cells.map(csvCell).join(',');

/** With a leading byte-order mark, so Excel reads names in other scripts correctly. */
export const csvFile = (header: string[], rows: (string | number | null | undefined)[][]): string =>
  '﻿' + [csvRow(header), ...rows.map(csvRow)].join('\r\n') + '\r\n';
