'use client';

import { Download } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Field } from '@/components/ui/Field';
import { apiCall } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { PRESET_LABELS, PRESETS, presetRange, todayIn, type Preset, type Range } from '@/lib/reports';
import type { getReport } from '@/server/services/reports';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

type Data = Awaited<ReturnType<typeof getReport>>;
const MONTH = new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const monthLabel = (m: string) => MONTH.format(new Date(`${m}-01T00:00:00Z`));
const lakh = (paise: number) => formatMoney(paise).replace(/\.00$/, '');

/** Revenue, jobs and throughput for a date range, and the Xero export (D87). */
export function ReportsView() {
  const [range, setRange] = useState<Range>(() => presetRange('six-months'));
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const preset = useMemo(() => PRESETS.find((p) => JSON.stringify(presetRange(p)) === JSON.stringify(range)) ?? null, [range]);

  useEffect(() => {
    let live = true;
    apiCall<Data>(`/api/v1/admin/reports?from=${range.from}&to=${range.to}`)
      .then((d) => live && (setData(d), setError(null)))
      .catch((e) => live && setError(e instanceof Error ? e.message : 'We could not load the report.'));
    return () => {
      live = false;
    };
  }, [range]);

  const maxMonth = Math.max(1, ...(data?.byMonth.map((m) => m.revenuePaise) ?? []));
  const maxProduct = Math.max(1, ...(data?.byProduct.map((p) => p.revenuePaise) ?? []));
  return (
    <div className={styles.stack}>
      <div className={styles.rangeBar}>
        <div className={styles.filtersRow} role="group" aria-label="Range">
          {PRESETS.map((p: Preset) => (
            <button key={p} type="button" className={styles.chipButton} aria-pressed={preset === p} onClick={() => setRange(presetRange(p))}>
              {PRESET_LABELS[p]}
            </button>
          ))}
        </div>
        <div className={styles.dates}>
          <Field label="From" type="date" value={range.from} max={todayIn()} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} />
          <Field label="To" type="date" value={range.to} max={todayIn()} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} />
        </div>
        <a className={styles.linkButton} href={`/api/v1/admin/reports/xero?from=${range.from}&to=${range.to}`}>
          <Download size={15} aria-hidden /> Export for Xero (CSV)
        </a>
      </div>

      {error && (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      )}
      {!data && !error && <Skeleton shape="stats" />}
      {data && (
        <>
          <ul className={styles.kpis} aria-label="Totals">
            <Kpi value={lakh(data.revenuePaise)} label="Revenue, tax included" />
            <Kpi value={String(data.jobs)} label="Jobs" />
            <Kpi value={lakh(data.averagePaise)} label="Average per job" />
            <Kpi value={data.averageDaysToComplete === null ? 'n/a' : `${data.averageDaysToComplete} days`} label="Payment to completion" />
          </ul>

          <section className={styles.panel} aria-labelledby="bymonth">
            <h2 id="bymonth" className={styles.h2}>
              Revenue by month
            </h2>
            <ul className={styles.bars}>
              {data.byMonth.map((m) => (
                <li key={m.month} className={styles.barRow}>
                  <span className={styles.barLabel}>{monthLabel(m.month)}</span>
                  <span className={styles.barTrack}>
                    <span className={styles.bar} style={{ width: `${(m.revenuePaise / maxMonth) * 100}%` }} />
                  </span>
                  <span className={styles.barValue}>
                    {lakh(m.revenuePaise)} <span className={styles.note}>({m.jobs})</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className={styles.panel} aria-labelledby="byproduct">
            <h2 id="byproduct" className={styles.h2}>
              Throughput by product
            </h2>
            {data.byProduct.length === 0 ? (
              <p className={styles.note}>No paid jobs in this range.</p>
            ) : (
              <ul className={styles.bars}>
                {data.byProduct.map((p) => (
                  <li key={p.name} className={styles.barRow}>
                    <span className={styles.barLabel}>{p.name}</span>
                    <span className={styles.barTrack}>
                      <span className={styles.bar} style={{ width: `${(p.revenuePaise / maxProduct) * 100}%` }} />
                    </span>
                    <span className={styles.barValue}>
                      {lakh(p.revenuePaise)}{' '}
                      <span className={styles.note}>
                        ({p.jobs} {p.jobs === 1 ? 'job' : 'jobs'})
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className={styles.note}>
            Counts jobs of paid orders that were not cancelled, by the day they were paid (India time). Refunds are made in the payment gateway and are not
            subtracted.
          </p>
        </>
      )}
    </div>
  );
}

const Kpi = ({ value, label }: { value: string; label: string }) => (
  <li className={styles.kpi}>
    <span className={styles.kpiValue}>{value}</span>
    <span className={styles.note}>{label}</span>
  </li>
);
