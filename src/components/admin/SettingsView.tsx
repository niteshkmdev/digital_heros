'use client';

import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogClose } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { apiCall, ApiClientError } from '@/lib/api-client';
import styles from '@/styles/modules/pages/admin.module.css';

const TABS = [
  { key: 'catalogue', label: 'Catalogue' },
  { key: 'tax', label: 'Tax and delivery' },
  { key: 'business', label: 'Business' },
] as const;

/** Lists and rules changed without a developer (D86): divisions, reusable lists, tax, business details. */
export function SettingsView() {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('catalogue');
  return (
    <div className={styles.stack}>
      <div className={styles.tabsRow} role="tablist" aria-label="Settings">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={styles.tab} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'catalogue' && (
        <>
          <Divisions />
          <Lists />
        </>
      )}
      {tab === 'tax' && <Tax />}
      {tab === 'business' && <Business />}
    </div>
  );
}

/** Turns the server's field messages into one string per field, and a sentence for the dialog. */
function readError(e: unknown): { fields: Record<string, string>; message: string } {
  if (e instanceof ApiClientError) return { fields: Object.fromEntries(Object.entries(e.fields ?? {}).map(([k, v]) => [k, v[0]])), message: e.message };
  return { fields: {}, message: 'That did not work.' };
}

/* ---------- divisions ---------- */

type Division = { id: string; slug: string; name: string; summary: string; icon: string; sort: number; active: boolean };
const blankDivision = { slug: '', name: '', summary: '', icon: 'package', sort: 0, active: true };

function Divisions() {
  const [rows, setRows] = useState<Division[] | null>(null);
  const [editing, setEditing] = useState<(typeof blankDivision & { id?: string }) | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    apiCall<{ divisions: Division[] }>('/api/v1/admin/divisions').then((r) => setRows(r.divisions));
  }, [tick]);

  const save = async () => {
    if (!editing) return;
    const { id, ...body } = editing;
    try {
      await apiCall(id ? `/api/v1/admin/divisions/${id}` : '/api/v1/admin/divisions', {
        method: id ? 'PUT' : 'POST',
        body: { ...body, sort: Number(body.sort) || 0 },
      });
      setEditing(null);
      setFields({});
      setMessage(null);
      setTick((n) => n + 1);
    } catch (e) {
      const r = readError(e);
      setFields(r.fields);
      setMessage(r.message);
    }
  };
  const set = (k: keyof typeof blankDivision) => (e: React.ChangeEvent<HTMLInputElement>) => setEditing({ ...editing!, [k]: e.target.value });

  return (
    <section className={styles.panel} aria-labelledby="div">
      <div className={styles.panelHead}>
        <h2 id="div" className={styles.h2}>
          Divisions
        </h2>
        <Button size="sm" icon={<Plus size={15} aria-hidden />} onClick={() => setEditing({ ...blankDivision, sort: rows?.length ?? 0 })}>
          Add
        </Button>
      </div>
      <p className={styles.note}>Product families in the shop menu. Every product belongs to one.</p>
      {!rows ? (
        <p className={styles.note}>Loading…</p>
      ) : (
        <ul className={styles.plain}>
          {rows.map((d) => (
            <li key={d.id} className={styles.lineRow}>
              <span className={styles.grow}>
                <span className={styles.strong}>{d.name}</span> <span className={styles.note}>/{d.slug}</span>
                {!d.active && <span className={`${styles.badge} ${styles.warn}`}> Hidden</span>}
              </span>
              <Button kind="quiet" size="sm" icon={<Pencil size={15} aria-hidden />} onClick={() => setEditing(d)} aria-label={`Edit ${d.name}`}>
                Edit
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog
        title={editing?.id ? 'Edit division' : 'Add division'}
        open={Boolean(editing)}
        onOpenChange={(o) => !o && (setEditing(null), setFields({}), setMessage(null))}
        actions={
          <>
            <DialogClose asChild>
              <Button kind="quiet">Cancel</Button>
            </DialogClose>
            <Button onClick={save}>Save</Button>
          </>
        }
      >
        {editing && (
          <>
            <Field label="Name" value={editing.name} onChange={set('name')} error={fields.name} />
            <Field label="Address (slug)" value={editing.slug} onChange={set('slug')} error={fields.slug} hint="Lowercase letters, numbers and dashes." />
            <Field label="Summary" value={editing.summary} onChange={set('summary')} error={fields.summary} />
            <Field label="Icon" value={editing.icon} onChange={set('icon')} error={fields.icon} hint="A Lucide icon name, such as sticker or trophy." />
            <Field label="Order in the menu" type="number" value={editing.sort} onChange={set('sort')} error={fields.sort} />
            <label className={styles.check}>
              <input type="checkbox" checked={editing.active} onChange={(e) => setEditing({ ...editing, active: e.target.checked })} /> Shown in the shop
            </label>
            {message && <p className={styles.alert}>{message}</p>}
          </>
        )}
      </Dialog>
    </section>
  );
}

/* ---------- reusable lists ---------- */

type List = { id: string; key: string; name: string; items: { id: string; label: string }[] };

function Lists() {
  const [lists, setLists] = useState<List[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');

  const load = useCallback(() => apiCall<{ lists: List[] }>('/api/v1/admin/settings/lists').then((r) => setLists(r.lists)), []);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn: () => Promise<{ lists: List[] }>) => {
    setError(null);
    try {
      setLists((await fn()).lists);
    } catch (e) {
      setError(readError(e).message);
    }
  };

  return (
    <section className={styles.panel} aria-labelledby="lists">
      <h2 id="lists" className={styles.h2}>
        Lists for options
      </h2>
      <p className={styles.note}>Products can copy these into an option. Prices are set per product.</p>
      {error && (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      )}
      {!lists ? <p className={styles.note}>Loading…</p> : lists.map((l) => <ListBlock key={l.id} list={l} run={run} />)}
      <form
        className={styles.inline}
        onSubmit={(e) => {
          e.preventDefault();
          if (!newName.trim()) return;
          void run(() => apiCall('/api/v1/admin/settings/lists', { body: { name: newName } })).then(() => setNewName(''));
        }}
      >
        <Field label="New list" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Paper weights" />
        <Button type="submit" size="sm" kind="secondary">
          Add list
        </Button>
      </form>
    </section>
  );
}

function ListBlock({ list, run }: { list: List; run: (fn: () => Promise<{ lists: List[] }>) => Promise<void> }) {
  const [label, setLabel] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; label: string } | null>(null);
  return (
    <div className={styles.listBlock}>
      <h3 className={styles.h3}>{list.name}</h3>
      <ul className={styles.chips}>
        {list.items.map((i) => (
          <li key={i.id} className={styles.chip}>
            {renaming?.id === i.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(() => apiCall(`/api/v1/admin/settings/items/${i.id}`, { method: 'PUT', body: { label: renaming.label } })).then(() =>
                    setRenaming(null),
                  );
                }}
              >
                <input
                  className={styles.chipInput}
                  aria-label={`Rename ${i.label}`}
                  value={renaming.label}
                  autoFocus
                  onChange={(e) => setRenaming({ id: i.id, label: e.target.value })}
                  onBlur={() => setRenaming(null)}
                />
              </form>
            ) : (
              <button type="button" className={styles.chipText} onClick={() => setRenaming({ id: i.id, label: i.label })} title="Rename">
                {i.label}
              </button>
            )}
            <button
              type="button"
              className={styles.chipRemove}
              aria-label={`Remove ${i.label}`}
              onClick={() => void run(() => apiCall(`/api/v1/admin/settings/items/${i.id}`, { method: 'DELETE' }))}
            >
              <Trash2 size={13} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <form
        className={styles.inline}
        onSubmit={(e) => {
          e.preventDefault();
          if (!label.trim()) return;
          void run(() => apiCall(`/api/v1/admin/settings/lists/${list.id}/items`, { body: { label } })).then(() => setLabel(''));
        }}
      >
        <Field label={`Add to ${list.name.toLowerCase()}`} value={label} onChange={(e) => setLabel(e.target.value)} />
        <Button type="submit" size="sm" kind="secondary">
          Add
        </Button>
      </form>
    </div>
  );
}

/* ---------- tax and delivery ---------- */

type TaxClass = { id: string; name: string; label: string; rateBp: number; isDefault: boolean };
const blankTax = { name: '', label: 'GST', rate: '18', isDefault: false };

function Tax() {
  const [rows, setRows] = useState<TaxClass[] | null>(null);
  const [editing, setEditing] = useState<(typeof blankTax & { id?: string }) | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    apiCall<{ taxClasses: TaxClass[] }>('/api/v1/admin/tax-classes').then((r) => setRows(r.taxClasses));
  }, [tick]);

  const save = async () => {
    if (!editing) return;
    const rate = Number(editing.rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) return setFields({ rate: 'Enter a rate from 0 to 100.' });
    try {
      const body = { name: editing.name, label: editing.label, rateBp: Math.round(rate * 100), isDefault: editing.isDefault };
      await apiCall(editing.id ? `/api/v1/admin/tax-classes/${editing.id}` : '/api/v1/admin/tax-classes', { method: editing.id ? 'PUT' : 'POST', body });
      setEditing(null);
      setFields({});
      setMessage(null);
      setTick((n) => n + 1);
    } catch (e) {
      const r = readError(e);
      setFields(r.fields);
      setMessage(r.message);
    }
  };
  const set = (k: 'name' | 'label' | 'rate') => (e: React.ChangeEvent<HTMLInputElement>) => setEditing({ ...editing!, [k]: e.target.value });

  return (
    <>
      <section className={styles.panel} aria-labelledby="tax">
        <div className={styles.panelHead}>
          <h2 id="tax" className={styles.h2}>
            Tax classes
          </h2>
          <Button size="sm" icon={<Plus size={15} aria-hidden />} onClick={() => setEditing({ ...blankTax })}>
            Add
          </Button>
        </div>
        <p className={styles.note}>The label (for example GST) and rate shown on prices and invoices. One class is the default for new products.</p>
        {!rows ? (
          <p className={styles.note}>Loading…</p>
        ) : (
          <ul className={styles.plain}>
            {rows.map((t) => (
              <li key={t.id} className={styles.lineRow}>
                <span className={styles.grow}>
                  <span className={styles.strong}>{t.name}</span>{' '}
                  <span className={styles.note}>
                    {t.label} {t.rateBp / 100}%
                  </span>
                  {t.isDefault && <span className={`${styles.badge} ${styles.good}`}> Default</span>}
                </span>
                <Button
                  kind="quiet"
                  size="sm"
                  icon={<Pencil size={15} aria-hidden />}
                  onClick={() => setEditing({ id: t.id, name: t.name, label: t.label, rate: String(t.rateBp / 100), isDefault: t.isDefault })}
                  aria-label={`Edit ${t.name}`}
                >
                  Edit
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Dialog
          title={editing?.id ? 'Edit tax class' : 'Add tax class'}
          open={Boolean(editing)}
          onOpenChange={(o) => !o && (setEditing(null), setFields({}), setMessage(null))}
          actions={
            <>
              <DialogClose asChild>
                <Button kind="quiet">Cancel</Button>
              </DialogClose>
              <Button onClick={save}>Save</Button>
            </>
          }
        >
          {editing && (
            <>
              <Field label="Name" value={editing.name} onChange={set('name')} error={fields.name} />
              <Field label="Label on prices" value={editing.label} onChange={set('label')} error={fields.label} hint="For example GST." />
              <Field label="Rate (%)" type="number" step="0.01" value={editing.rate} onChange={set('rate')} error={fields.rate ?? fields.rateBp} />
              <label className={styles.check}>
                <input type="checkbox" checked={editing.isDefault} onChange={(e) => setEditing({ ...editing, isDefault: e.target.checked })} /> Default for new
                products
              </label>
              {message && <p className={styles.alert}>{message}</p>}
            </>
          )}
        </Dialog>
      </section>
      <section className={styles.panel} aria-labelledby="delivery">
        <h2 id="delivery" className={styles.h2}>
          Delivery
        </h2>
        <p className={styles.note}>Delivery is free across India. Prices already include it, so there is nothing to set here yet.</p>
      </section>
    </>
  );
}

/* ---------- business ---------- */

function Business() {
  const [form, setForm] = useState<{ name: string; supportEmail: string; gstin: string | null; invoiceAddress: string } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    apiCall<{ name: string; supportEmail: string; gstin: string | null; invoiceAddress: string }>('/api/v1/admin/settings/business').then(setForm);
  }, []);
  if (!form) return <p className={styles.note}>Loading…</p>;
  const set = (k: 'name' | 'supportEmail' | 'gstin' | 'invoiceAddress') => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const save = async () => {
    setFields({});
    setMessage(null);
    try {
      await apiCall('/api/v1/admin/settings/business', { method: 'PUT', body: { ...form, gstin: form.gstin ?? '' } });
      setMessage({ ok: true, text: 'Saved.' });
    } catch (e) {
      const r = readError(e);
      setFields(r.fields);
      setMessage({ ok: false, text: r.message });
    }
  };

  return (
    <form
      className={styles.formCard}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h2 className={styles.h2}>Business details</h2>
      <p className={styles.note}>Printed on invoices and used in emails.</p>
      <Field label="Business name" value={form.name} onChange={set('name')} error={fields.name} />
      <Field label="Support email" type="email" value={form.supportEmail} onChange={set('supportEmail')} error={fields.supportEmail} />
      <Field label="GSTIN (optional)" value={form.gstin ?? ''} onChange={set('gstin')} error={fields.gstin} />
      <label className={styles.label}>
        Invoice address
        <textarea className={styles.textarea} value={form.invoiceAddress} maxLength={400} onChange={set('invoiceAddress')} />
      </label>
      {message && (
        <p className={message.ok ? styles.okText : styles.alert} role={message.ok ? 'status' : 'alert'}>
          {message.text}
        </p>
      )}
      <div>
        <Button type="submit">Save</Button>
      </div>
    </form>
  );
}
