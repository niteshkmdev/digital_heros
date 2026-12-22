'use client';

import { Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import type { ProductDocument } from '@/lib/catalogue/document';
import styles from '@/styles/modules/pages/admin.module.css';
import { AreaField, CheckField, MoneyField, NumField, PriceEffect, Select, TextField, type PriceMode } from './fields';

export type Doc = ProductDocument;
export type Edit = (change: (d: Doc) => void) => void;
type Err = Record<string, string>;
type Preset = Extract<Doc['sizing'], { mode: 'preset' }>['presets'][number];
type Opt = Doc['options'][number];

const slugify = (v: string) =>
  v
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/* ---------- Basics ---------- */

export function BasicsTab({ doc, edit, err, divisions, isNew }: { doc: Doc; edit: Edit; err: Err; divisions: { id: string; name: string }[]; isNew: boolean }) {
  return (
    <div className={styles.stack}>
      <div className={styles.grid2}>
        <TextField
          label="Product name"
          value={doc.name}
          maxLength={120}
          error={err.name}
          onChange={(v) =>
            edit((d) => {
              // the address follows the name until the product has been saved once
              if (isNew && d.slug === slugify(d.name)) d.slug = slugify(v);
              d.name = v;
            })
          }
        />
        <TextField
          label="Address (slug)"
          value={doc.slug}
          error={err.slug}
          hint="Used in the web address, for example /design/numbers."
          onChange={(v) => edit((d) => void (d.slug = v))}
        />
      </div>
      <AreaField
        label="Summary"
        value={doc.summary}
        maxLength={500}
        error={err.summary}
        hint="One or two sentences shown on the product page."
        onChange={(v) => edit((d) => void (d.summary = v))}
      />
      <div className={styles.grid3}>
        <Select
          label="Division"
          value={doc.divisionId}
          onValueChange={(v) => edit((d) => void (d.divisionId = v))}
          options={divisions.map((d) => ({ value: d.id, label: d.name }))}
        />
        <NumField label="Order in menus" value={doc.sort} min={0} onChange={(v) => edit((d) => void (d.sort = Math.round(v)))} error={err.sort} />
        <TextField
          label="Picture key (optional)"
          value={doc.artKey ?? ''}
          onChange={(v) => edit((d) => void (d.artKey = v.trim() || null))}
          hint="Names the illustration used for this product."
        />
      </div>
    </div>
  );
}

/* ---------- Size ---------- */

const defaultPreset = (n: number): Preset => ({
  code: `size-${n}`,
  label: `Size ${n}`,
  widthMm: 100,
  heightMm: 100,
  priceMode: 'none',
  amount: 0,
  isDefault: n === 1,
});

export function SizeTab({ doc, edit, err }: { doc: Doc; edit: Edit; err: Err }) {
  const s = doc.sizing;
  const setMode = (mode: string) =>
    edit((d) => {
      if (mode === 'free')
        d.sizing = {
          mode: 'free',
          minWidthMm: 20,
          minHeightMm: 20,
          maxWidthMm: 500,
          maxHeightMm: 500,
          defaultWidthMm: 100,
          defaultHeightMm: 70,
          allowSwap: false,
        };
      else if (mode === 'preset') d.sizing = { mode: 'preset', presets: [defaultPreset(1)] };
      else d.sizing = { mode: 'fixed', widthMm: 100, heightMm: 100 };
    });
  return (
    <div className={styles.stack}>
      <Select
        label="How the customer chooses a size"
        value={s.mode}
        onValueChange={setMode}
        options={[
          { value: 'free', label: 'Any size within limits' },
          { value: 'preset', label: 'Named sizes (A5, A6…)' },
          { value: 'fixed', label: 'One fixed size' },
        ]}
      />
      {s.mode === 'free' && (
        <div className={styles.grid2}>
          <NumField
            label="Smallest width (mm)"
            value={s.minWidthMm}
            min={1}
            onChange={(v) => edit((d) => d.sizing.mode === 'free' && void (d.sizing.minWidthMm = v))}
          />
          <NumField
            label="Smallest height (mm)"
            value={s.minHeightMm}
            min={1}
            onChange={(v) => edit((d) => d.sizing.mode === 'free' && void (d.sizing.minHeightMm = v))}
          />
          <NumField
            label="Largest width (mm)"
            value={s.maxWidthMm}
            min={1}
            onChange={(v) => edit((d) => d.sizing.mode === 'free' && void (d.sizing.maxWidthMm = v))}
          />
          <NumField
            label="Largest height (mm)"
            value={s.maxHeightMm}
            min={1}
            onChange={(v) => edit((d) => d.sizing.mode === 'free' && void (d.sizing.maxHeightMm = v))}
          />
          <NumField
            label="Starting width (mm)"
            value={s.defaultWidthMm}
            min={1}
            onChange={(v) => edit((d) => d.sizing.mode === 'free' && void (d.sizing.defaultWidthMm = v))}
          />
          <NumField
            label="Starting height (mm)"
            value={s.defaultHeightMm}
            min={1}
            onChange={(v) => edit((d) => d.sizing.mode === 'free' && void (d.sizing.defaultHeightMm = v))}
          />
          <CheckField
            label="Customers can turn the size the other way round"
            checked={s.allowSwap}
            onChange={(v) => edit((d) => d.sizing.mode === 'free' && void (d.sizing.allowSwap = v))}
          />
        </div>
      )}
      {s.mode === 'fixed' && (
        <div className={styles.grid2}>
          <NumField label="Width (mm)" value={s.widthMm} min={1} onChange={(v) => edit((d) => d.sizing.mode === 'fixed' && void (d.sizing.widthMm = v))} />
          <NumField label="Height (mm)" value={s.heightMm} min={1} onChange={(v) => edit((d) => d.sizing.mode === 'fixed' && void (d.sizing.heightMm = v))} />
        </div>
      )}
      {s.mode === 'preset' && (
        <>
          {s.presets.map((p, i) => {
            const set = (change: (x: Preset) => void) => edit((d) => d.sizing.mode === 'preset' && change(d.sizing.presets[i]));
            return (
              <div key={i} className={styles.subCard}>
                <div className={styles.subHead}>
                  <strong>{p.label || `Size ${i + 1}`}</strong>
                  <Button
                    kind="quiet"
                    size="sm"
                    icon={<Trash2 size={15} aria-hidden />}
                    disabled={s.presets.length === 1}
                    onClick={() => edit((d) => d.sizing.mode === 'preset' && void d.sizing.presets.splice(i, 1))}
                  >
                    Remove
                  </Button>
                </div>
                <div className={styles.grid2}>
                  <TextField label="Name" value={p.label} error={err[`sizing.presets.${i}.label`]} onChange={(v) => set((x) => void (x.label = v))} />
                  <TextField
                    label="Code"
                    value={p.code}
                    error={err[`sizing.presets.${i}.code`]}
                    hint="Lowercase letters, numbers, dashes. Saved orders refer to it."
                    onChange={(v) => set((x) => void (x.code = v))}
                  />
                  <NumField label="Width (mm)" value={p.widthMm} min={1} onChange={(v) => set((x) => void (x.widthMm = v))} />
                  <NumField label="Height (mm)" value={p.heightMm} min={1} onChange={(v) => set((x) => void (x.heightMm = v))} />
                </div>
                <PriceEffect
                  label={p.label || 'Size'}
                  mode={p.priceMode}
                  amount={p.amount}
                  allow={['none', 'unit', 'area']}
                  onChange={(m, a) => set((x) => ((x.priceMode = m as Preset['priceMode']), (x.amount = a)))}
                />
                <CheckField
                  label="Chosen when the customer has not picked one"
                  checked={p.isDefault}
                  onChange={(v) => edit((d) => d.sizing.mode === 'preset' && d.sizing.presets.forEach((q, j) => (q.isDefault = v && j === i)))}
                />
              </div>
            );
          })}
          <div>
            <Button
              kind="secondary"
              size="sm"
              icon={<Plus size={15} aria-hidden />}
              onClick={() => edit((d) => d.sizing.mode === 'preset' && void d.sizing.presets.push(defaultPreset(d.sizing.presets.length + 1)))}
            >
              Add a size
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Print setup ---------- */

export function PrintTab({ doc, edit }: { doc: Doc; edit: Edit }) {
  const p = doc.print;
  return (
    <div className={styles.stack}>
      <div className={styles.grid3}>
        <NumField
          label="Bleed (mm)"
          value={p.bleedMm}
          min={0}
          max={50}
          onChange={(v) => edit((d) => void (d.print.bleedMm = Math.round(v)))}
          hint="Artwork that runs past the cut line."
        />
        <NumField
          label="Safe margin (mm)"
          value={p.safeMm}
          min={0}
          max={50}
          onChange={(v) => edit((d) => void (d.print.safeMm = Math.round(v)))}
          hint="Keep text inside this edge."
        />
        <NumField label="Resolution (dpi)" value={p.dpi} min={72} max={2400} onChange={(v) => edit((d) => void (d.print.dpi = Math.round(v)))} />
      </div>
      <fieldset className={styles.fieldset}>
        <legend className={styles.efLabel}>Ways to supply artwork</legend>
        <CheckField label="Design it in the browser" checked={p.routeDesigner} onChange={(v) => edit((d) => void (d.print.routeDesigner = v))} />
        <CheckField label="Upload finished artwork" checked={p.routeUpload} onChange={(v) => edit((d) => void (d.print.routeUpload = v))} />
        <CheckField
          label="Make one file per row of a CSV list"
          checked={p.routeCsv}
          onChange={(v) => edit((d) => void (d.print.routeCsv = v))}
          hint="Race numbers, name badges."
        />
      </fieldset>
    </div>
  );
}

/* ---------- Options ---------- */

const TYPE_LABELS: Record<Opt['type'], string> = {
  choice: 'Choice from a list',
  toggle: 'Yes or no',
  text: 'Text typed by the customer',
  number: 'A number',
  file: 'A file (such as a CSV list)',
};
const blankOption = (n: number): Opt => ({
  key: `option-${n}`,
  label: `Option ${n}`,
  type: 'choice',
  help: '',
  required: false,
  minValue: null,
  maxValue: null,
  defaultValue: null,
  maxLength: null,
  priceMode: 'none',
  amount: 0,
  values: [],
});

export function OptionsTab({ doc, edit, err, lists }: { doc: Doc; edit: Edit; err: Err; lists: { name: string; items: { label: string }[] }[] }) {
  return (
    <div className={styles.stack}>
      <p className={styles.note}>Choices the customer makes besides size and quantity. Each can change the price.</p>
      {doc.options.map((o, i) => {
        const set = (change: (x: Opt) => void) => edit((d) => change(d.options[i]));
        return (
          <div key={i} className={styles.subCard}>
            <div className={styles.subHead}>
              <strong>{o.label || `Option ${i + 1}`}</strong>
              <Button kind="quiet" size="sm" icon={<Trash2 size={15} aria-hidden />} onClick={() => edit((d) => void d.options.splice(i, 1))}>
                Remove
              </Button>
            </div>
            <div className={styles.grid2}>
              <TextField label="Question shown" value={o.label} error={err[`options.${i}.label`]} onChange={(v) => set((x) => void (x.label = v))} />
              <TextField
                label="Code"
                value={o.key}
                error={err[`options.${i}.key`]}
                hint="Lowercase letters, numbers, dashes. Saved orders refer to it."
                onChange={(v) => set((x) => void (x.key = v))}
              />
              <Select
                label="Kind of answer"
                value={o.type}
                onValueChange={(t) =>
                  set((x) => {
                    x.type = t as Opt['type'];
                    x.priceMode = 'none';
                    x.amount = 0;
                  })
                }
                options={(Object.keys(TYPE_LABELS) as Opt['type'][]).map((t) => ({ value: t, label: TYPE_LABELS[t] }))}
              />
              <TextField label="Help text (optional)" value={o.help} maxLength={300} onChange={(v) => set((x) => void (x.help = v))} />
            </div>
            <CheckField label="The customer must answer" checked={o.required} onChange={(v) => set((x) => void (x.required = v))} />
            {o.type === 'number' && (
              <div className={styles.grid3}>
                <NumField label="Smallest" value={o.minValue ?? 0} onChange={(v) => set((x) => void (x.minValue = Math.round(v)))} />
                <NumField label="Largest" value={o.maxValue ?? 100} onChange={(v) => set((x) => void (x.maxValue = Math.round(v)))} />
                <NumField label="Starting value" value={o.defaultValue ?? 0} onChange={(v) => set((x) => void (x.defaultValue = Math.round(v)))} />
              </div>
            )}
            {o.type === 'text' && (
              <NumField
                label="Longest answer (characters)"
                value={o.maxLength ?? 60}
                min={1}
                max={500}
                onChange={(v) => set((x) => void (x.maxLength = Math.round(v)))}
              />
            )}
            {(o.type === 'toggle' || o.type === 'text' || o.type === 'number' || o.type === 'file') && (
              <PriceEffect
                label={o.label || 'Option'}
                mode={o.priceMode}
                amount={o.amount}
                allow={o.type === 'number' ? ['none', 'unit', 'order'] : ['none', 'unit', 'area', 'mult', 'order']}
                onChange={(m, a) => set((x) => ((x.priceMode = m), (x.amount = a)))}
              />
            )}
            {o.type === 'choice' && <ValuesEditor option={o} index={i} edit={edit} err={err} lists={lists} />}
          </div>
        );
      })}
      <div>
        <Button
          kind="secondary"
          size="sm"
          icon={<Plus size={15} aria-hidden />}
          onClick={() => edit((d) => void d.options.push(blankOption(d.options.length + 1)))}
        >
          Add an option
        </Button>
      </div>
    </div>
  );
}

function ValuesEditor({
  option,
  index,
  edit,
  err,
  lists,
}: {
  option: Opt;
  index: number;
  edit: Edit;
  err: Err;
  lists: { name: string; items: { label: string }[] }[];
}) {
  const copy = (name: string) => {
    const list = lists.find((l) => l.name === name);
    if (!list) return;
    edit((d) => {
      const o = d.options[index];
      for (const item of list.items) {
        const code = slugify(item.label) || 'value';
        if (!o.values.some((v) => v.code === code))
          o.values.push({ code, label: item.label, priceMode: 'none', amount: 0, isDefault: o.values.length === 0, active: true });
      }
    });
  };
  return (
    <div className={styles.stack}>
      <h4 className={styles.h3}>Answers</h4>
      {option.values.map((v, j) => {
        const set = (change: (x: Opt['values'][number]) => void) => edit((d) => change(d.options[index].values[j]));
        return (
          <div key={j} className={styles.subCard}>
            <div className={styles.subHead}>
              <strong>{v.label || `Answer ${j + 1}`}</strong>
              <Button kind="quiet" size="sm" icon={<Trash2 size={15} aria-hidden />} onClick={() => edit((d) => void d.options[index].values.splice(j, 1))}>
                Remove
              </Button>
            </div>
            <div className={styles.grid2}>
              <TextField label="Name" value={v.label} error={err[`options.${index}.values.${j}.label`]} onChange={(x) => set((y) => void (y.label = x))} />
              <TextField label="Code" value={v.code} error={err[`options.${index}.values.${j}.code`]} onChange={(x) => set((y) => void (y.code = x))} />
            </div>
            <PriceEffect
              label={v.label || 'Answer'}
              mode={v.priceMode}
              amount={v.amount}
              onChange={(m, a) => set((y) => ((y.priceMode = m), (y.amount = a)))}
            />
            <div className={styles.grid2}>
              <CheckField
                label="Chosen at the start"
                checked={v.isDefault}
                onChange={(x) => edit((d) => d.options[index].values.forEach((y, k) => (y.isDefault = x && k === j)))}
              />
              <CheckField label="Available to customers" checked={v.active} onChange={(x) => set((y) => void (y.active = x))} />
            </div>
          </div>
        );
      })}
      <div className={styles.actions}>
        <Button
          kind="secondary"
          size="sm"
          icon={<Plus size={15} aria-hidden />}
          onClick={() =>
            edit(
              (d) =>
                void d.options[index].values.push({
                  code: `answer-${d.options[index].values.length + 1}`,
                  label: `Answer ${d.options[index].values.length + 1}`,
                  priceMode: 'none',
                  amount: 0,
                  isDefault: d.options[index].values.length === 0,
                  active: true,
                }),
            )
          }
        >
          Add an answer
        </Button>
        {lists.length > 0 && (
          <Select
            label="Copy from a settings list"
            hideLabel
            placeholder="Copy from a settings list"
            onValueChange={copy}
            value=""
            options={lists.map((l) => ({ value: l.name, label: `Copy: ${l.name}` }))}
          />
        )}
      </div>
    </div>
  );
}

/* ---------- Quantity and discounts ---------- */

export function QuantityTab({ doc, edit, err }: { doc: Doc; edit: Edit; err: Err }) {
  return (
    <div className={styles.stack}>
      <div className={styles.grid2}>
        <NumField
          label="Smallest order (units)"
          value={doc.qty.min}
          min={1}
          error={err['qty.min']}
          onChange={(v) => edit((d) => void (d.qty.min = Math.round(v)))}
        />
        <NumField
          label="Largest order (units)"
          value={doc.qty.max}
          min={1}
          error={err['qty.max']}
          onChange={(v) => edit((d) => void (d.qty.max = Math.round(v)))}
        />
        <NumField
          label="Steps (units)"
          value={doc.qty.step}
          min={1}
          onChange={(v) => edit((d) => void (d.qty.step = Math.round(v)))}
          hint="10 means 10, 20, 30…"
        />
        <NumField label="Starting quantity" value={doc.qty.default} min={1} onChange={(v) => edit((d) => void (d.qty.default = Math.round(v)))} />
      </div>
      <h3 className={styles.h3}>Discounts for larger orders</h3>
      {doc.tiers.length === 0 && <p className={styles.note}>No discounts yet.</p>}
      {doc.tiers.map((t, i) => (
        <div key={i} className={styles.subCard}>
          <div className={styles.grid2}>
            <NumField label="From this many units" value={t.minQty} min={1} onChange={(v) => edit((d) => void (d.tiers[i].minQty = Math.round(v)))} />
            <NumField
              label="Discount (%)"
              value={t.discountBp / 100}
              min={0}
              max={99.99}
              step={0.01}
              onChange={(v) => edit((d) => void (d.tiers[i].discountBp = Math.round(v * 100)))}
            />
          </div>
          <div>
            <Button kind="quiet" size="sm" icon={<Trash2 size={15} aria-hidden />} onClick={() => edit((d) => void d.tiers.splice(i, 1))}>
              Remove
            </Button>
          </div>
        </div>
      ))}
      <div>
        <Button
          kind="secondary"
          size="sm"
          icon={<Plus size={15} aria-hidden />}
          onClick={() => edit((d) => void d.tiers.push({ minQty: (d.tiers.at(-1)?.minQty ?? d.qty.min) + 100, discountBp: 500 }))}
        >
          Add a discount
        </Button>
      </div>
    </div>
  );
}

/* ---------- Charges and tax ---------- */

export function ChargesTab({
  doc,
  edit,
  err,
  taxClasses,
}: {
  doc: Doc;
  edit: Edit;
  err: Err;
  taxClasses: { id: string; name: string; label: string; rateBp: number }[];
}) {
  return (
    <div className={styles.stack}>
      <div className={styles.grid2}>
        <MoneyField
          label="Base price per unit"
          value={doc.price.basePaise}
          error={err['price.basePaise']}
          onChange={(v) => edit((d) => void (d.price.basePaise = v))}
          hint="Before size, options and discounts."
        />
        <MoneyField
          label="Extra per square metre"
          value={doc.price.areaRatePaise}
          onChange={(v) => edit((d) => void (d.price.areaRatePaise = v))}
          hint="For any-size products: area × this rate."
        />
        <MoneyField
          label="Setup charge per order"
          value={doc.price.setupPaise}
          onChange={(v) => edit((d) => void (d.price.setupPaise = v))}
          hint="Charged once, for example a custom die."
        />
        <MoneyField
          label="Minimum order total"
          value={doc.price.minOrderPaise}
          onChange={(v) => edit((d) => void (d.price.minOrderPaise = v))}
          hint="Small orders are raised to this before tax."
        />
      </div>
      <Select
        label="Tax class"
        value={doc.taxClassId}
        onValueChange={(v) => edit((d) => void (d.taxClassId = v))}
        options={taxClasses.map((t) => ({ value: t.id, label: `${t.name} (${t.label} ${t.rateBp / 100}%)` }))}
      />
      <p className={styles.note}>Delivery is free. Tax classes are edited in Settings.</p>
    </div>
  );
}

/* ---------- Templates ---------- */

export function TemplatesTab({
  productId,
  templates,
}: {
  productId: string | null;
  templates: { id: string; name: string; status: string; widthMm: number; heightMm: number }[];
}) {
  if (!productId) return <p className={styles.note}>Save the product first. Then you can add templates to it.</p>;
  return (
    <div className={styles.stack}>
      <p className={styles.note}>Starting layouts customers pick in the designer.</p>
      {templates.length === 0 ? (
        <p className={styles.note}>This product has no templates yet.</p>
      ) : (
        <ul className={styles.plain}>
          {templates.map((t) => (
            <li key={t.id} className={styles.lineRow}>
              <span className={styles.grow}>
                <Link href={`/admin/templates/${t.id}`} className={styles.strong}>
                  {t.name}
                </Link>{' '}
                <span className={styles.note}>
                  {t.widthMm} × {t.heightMm} mm · {t.status}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div>
        <Link href={`/admin/templates/new?product=${productId}`}>Add a template</Link>
      </div>
    </div>
  );
}

export type { PriceMode };
