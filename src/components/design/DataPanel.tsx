'use client';

import { ChevronLeft, ChevronRight, FileSpreadsheet, TriangleAlert } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import type { CsvData } from '@/lib/design/csv';
import type { Scene, TextElement } from '@/lib/design/scene';
import styles from '@/styles/modules/components/designer.module.css';

const NONE = '__none__';

type Props = {
  csv: CsvData | null;
  fileName: string | null;
  row: number;
  scene: Scene;
  busy: boolean;
  signedIn: boolean;
  problemRows: { row: number; why: string }[] | null;
  onFile: (file: File) => void;
  onRow: (row: number) => void;
  onMap: (elementId: string, column: string | null) => void;
  onCheck: () => void;
  onClear: () => void;
};

/** Merge a list: one artwork per row of a CSV. The real files are made on the server; this is the preview. */
export function DataPanel({ csv, fileName, row, scene, busy, signedIn, problemRows, onFile, onRow, onMap, onCheck, onClear }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const texts = scene.elements.filter((e): e is TextElement => e.kind === 'text' && !e.locked);

  return (
    <div className={styles.stack}>
      <p className={styles.hint}>Upload a list (CSV) and link each text to a column. We make one artwork per row.</p>
      <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      <div className={styles.row}>
        <Button kind="quiet" size="sm" icon={<FileSpreadsheet size={15} aria-hidden />} disabled={busy} onClick={() => input.current?.click()}>
          {csv ? 'Choose another file' : 'Choose a CSV file'}
        </Button>
        {csv && (
          <Button kind="quiet" size="sm" onClick={onClear}>
            Remove
          </Button>
        )}
      </div>
      {!signedIn && csv && <p className={styles.hint}>Sign in to keep this file with your order.</p>}

      {csv && (
        <>
          <p>
            <strong>{fileName}</strong>: {csv.totalRows} rows, {csv.columns.length} columns
          </p>
          {csv.problems.map((p) => (
            <p key={p} className={styles.alert}>
              <TriangleAlert size={15} aria-hidden /> {p}
            </p>
          ))}

          <div className={styles.row} role="group" aria-label="Preview row">
            <Button kind="quiet" size="sm" aria-label="Previous row" disabled={row <= 0} onClick={() => onRow(row - 1)} icon={<ChevronLeft size={16} aria-hidden />}>
              Prev
            </Button>
            <span aria-live="polite">
              Row {row + 1} of {csv.rows.length}
            </span>
            <Button kind="quiet" size="sm" aria-label="Next row" disabled={row >= csv.rows.length - 1} onClick={() => onRow(row + 1)} icon={<ChevronRight size={16} aria-hidden />}>
              Next
            </Button>
          </div>

          <h2 className={styles.h3}>Link text to columns</h2>
          {texts.length === 0 ? (
            <p className={styles.hint}>Add some text first.</p>
          ) : (
            texts.map((t) => (
              <Select
                key={t.id}
                label={t.label ?? (t.text.slice(0, 24) || 'Text')}
                value={t.csvColumn && csv.columns.includes(t.csvColumn) ? t.csvColumn : NONE}
                onValueChange={(v) => onMap(t.id, v === NONE ? null : v)}
                options={[{ value: NONE, label: 'Not linked' }, ...csv.columns.map((c) => ({ value: c, label: c }))]}
              />
            ))
          )}

          <Button kind="secondary" size="sm" disabled={busy} onClick={onCheck}>
            Check every row
          </Button>
          {problemRows &&
            (problemRows.length === 0 ? (
              <p className={styles.ok}>Every row fits.</p>
            ) : (
              <div role="status">
                <p className={styles.alert}>
                  <TriangleAlert size={15} aria-hidden /> {problemRows.length} row{problemRows.length === 1 ? '' : 's'} {problemRows.length === 1 ? 'needs' : 'need'} attention:
                </p>
                <ul className={styles.rows}>
                  {problemRows.slice(0, 20).map((p) => (
                    <li key={p.row}>
                      <button type="button" onClick={() => onRow(p.row)}>
                        Row {p.row + 1}: {p.why}
                      </button>
                    </li>
                  ))}
                </ul>
                {problemRows.length > 20 && <p className={styles.hint}>and {problemRows.length - 20} more.</p>}
              </div>
            ))}
        </>
      )}
    </div>
  );
}
