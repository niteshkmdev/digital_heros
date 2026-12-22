/**
 * Reads a CSV for the designer's preview (race numbers, MTB boards). Only the browser's
 * preview uses this; the real merge, one file per row, runs on the server (section 08).
 * Handles quotes, doubled quotes, line breaks inside quotes, CRLF, a byte-order mark and a
 * semicolon or tab instead of a comma (Excel in some locales saves semicolons).
 */
export const CSV_LIMITS = { maxRows: 5000, maxColumns: 30 } as const;

export type CsvData = {
  columns: string[];
  rows: Record<string, string>[];
  /** rows in the file, which may be more than the rows kept */
  totalRows: number;
  problems: string[];
};

function detectDelimiter(headerLine: string): string {
  const [best] = [',', ';', '\t'].map((d) => [d, headerLine.split(d).length - 1] as const).sort((a, b) => b[1] - a[1]);
  return best[1] > 0 ? best[0] : ',';
}

/** Splits text into records, honouring quotes. Stops after `limit` records. */
function records(text: string, delimiter: string, limit: number): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length && out.length < limit; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      out.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (out.length < limit && (field !== '' || row.length)) {
    row.push(field);
    out.push(row);
  }
  return out;
}

export function parseCsv(input: string): CsvData {
  const text = input.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r\n|\n|\r/, 1)[0] ?? '';
  const delimiter = detectDelimiter(firstLine);
  // one extra record for the header, and one more to learn whether the file has more rows than we keep
  const all = records(text, delimiter, CSV_LIMITS.maxRows + 2).filter((r) => r.some((f) => f.trim() !== ''));
  const problems: string[] = [];
  if (all.length === 0) return { columns: [], rows: [], totalRows: 0, problems: ['The file is empty.'] };

  const columns = all[0].map((c) => c.trim());
  if (columns.length > CSV_LIMITS.maxColumns) problems.push(`The file has more than ${CSV_LIMITS.maxColumns} columns.`);
  if (columns.some((c) => c === '')) problems.push('Every column needs a name in the first row.');
  const dup = columns.find((c, i) => c && columns.indexOf(c) !== i);
  if (dup) problems.push(`Two columns are called "${dup}".`);

  const body = all.slice(1);
  const kept = body.slice(0, CSV_LIMITS.maxRows);
  const rows = kept.map((r) => Object.fromEntries(columns.map((c, i) => [c, (r[i] ?? '').trim()])));
  if (body.length > CSV_LIMITS.maxRows) problems.push(`Only the first ${CSV_LIMITS.maxRows} rows are used.`);
  if (rows.length === 0) problems.push('The file has a header row but no data rows.');
  return { columns, rows, totalRows: body.length, problems };
}
