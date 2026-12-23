/**
 * A spreadsheet runs a cell that starts with = + - @ (or a tab or line break) as a formula.
 * Customers type names and descriptions that end up in our CSV files, so those cells get a
 * leading apostrophe, which spreadsheets show as plain text.
 */
export const safeCell = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
