'use client';

import { AlignCenter, AlignLeft, AlignRight, Copy, Image as ImageIcon, Layers, Lock, Trash2, TriangleAlert, Type } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { FONT_FAMILIES, findFamily, nearestWeight } from '@/lib/design/fonts';
import type { Scene, SceneElement, TextElement } from '@/lib/design/scene';
import { isEditable, reorder, updateElement } from '@/lib/design/scene-ops';
import type { ElementReport } from '@/lib/design/svg';
import { cx } from '@/lib/format';
import { NumberInput } from './NumberInput';
import styles from '@/styles/modules/components/designer.module.css';

type Props = {
  scene: Scene;
  selectedId: string | null;
  report: Record<string, ElementReport>;
  onSelect: (id: string | null) => void;
  onApply: (scene: Scene) => void;
  onBegin: () => void;
  onLive: (scene: Scene) => void;
  onEnd: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onReplaceImage: (id: string) => void;
  productDpi: number;
};

const name = (e: SceneElement) => e.label ?? (e.kind === 'text' ? (e.text.split('\n')[0] || 'Text').slice(0, 24) : e.kind === 'image' ? 'Image' : 'Shape');

/** The layers list and the settings of the selected element. */
export function ElementPanel({ scene, selectedId, report, onSelect, onApply, onBegin, onLive, onEnd, onDuplicate, onDelete, onReplaceImage, productDpi }: Props) {
  const sel = scene.elements.find((e) => e.id === selectedId);
  const live = (patch: Partial<SceneElement>) => sel && onLive(updateElement(scene, sel.id, patch));
  const apply = (patch: Partial<SceneElement>) => sel && onApply(updateElement(scene, sel.id, patch));
  const text: TextElement | null = sel?.kind === 'text' ? sel : null;
  const editable = sel ? isEditable(sel) : false;
  const rep = sel ? report[sel.id] : undefined;
  const family = text ? findFamily(text.font) : undefined;

  return (
    <div className={styles.stack}>
      <section aria-labelledby="layers-title">
        <h3 id="layers-title" className={styles.h3}>
          <Layers size={16} aria-hidden /> Layers
        </h3>
        {scene.elements.length === 0 ? (
          <p className={styles.hint}>Nothing here yet. Add text or a logo from the bar above the design.</p>
        ) : (
          <ul className={styles.layers}>
            {[...scene.elements].reverse().map((e) => (
              <li key={e.id}>
                <button type="button" className={cx(styles.layer, e.id === selectedId && styles.layerOn)} aria-pressed={e.id === selectedId} onClick={() => onSelect(e.id)}>
                  {e.kind === 'text' ? <Type size={15} aria-hidden /> : e.kind === 'image' ? <ImageIcon size={15} aria-hidden /> : <Layers size={15} aria-hidden />}
                  <span>{name(e)}</span>
                  {!isEditable(e) && <Lock size={13} aria-label="Fixed by the template" />}
                  {report[e.id]?.overflow && <TriangleAlert size={14} className={styles.warn} aria-label="Text does not fit" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {sel && (
        <section aria-labelledby="sel-title" className={styles.stack}>
          <h3 id="sel-title" className={styles.h3}>
            {name(sel)}
          </h3>
          {!editable && <p className={styles.hint}>This part is fixed by the template.</p>}

          {editable && (
            <div className={styles.row}>
              <Button kind="quiet" size="sm" icon={<Copy size={15} aria-hidden />} onClick={onDuplicate}>
                Duplicate
              </Button>
              <Button kind="danger" size="sm" icon={<Trash2 size={15} aria-hidden />} onClick={onDelete}>
                Delete
              </Button>
              <Button kind="quiet" size="sm" onClick={() => onApply(reorder(scene, sel.id, 1))}>
                Forward
              </Button>
              <Button kind="quiet" size="sm" onClick={() => onApply(reorder(scene, sel.id, -1))}>
                Back
              </Button>
            </div>
          )}

          {text && (
            <>
              <div className={styles.lbl}>
                <label htmlFor="el-text">Text</label>
                <textarea
                  id="el-text"
                  className={styles.textarea}
                  rows={3}
                  value={text.text}
                  disabled={!editable}
                  maxLength={500}
                  onFocus={onBegin}
                  onChange={(e) => live({ text: e.target.value })}
                  onBlur={onEnd}
                />
                {text.csvColumn && <p className={styles.hint}>Filled from the “{text.csvColumn}” column of your list.</p>}
              </div>
              <div className={styles.two}>
                <Select
                  label="Font"
                  value={text.font}
                  disabled={!editable}
                  onValueChange={(font) => apply({ font, weight: nearestWeight(font, text.weight) } as Partial<TextElement>)}
                  options={FONT_FAMILIES.map((f) => ({ value: f.name, label: f.name }))}
                />
                <Select
                  label="Weight"
                  value={String(nearestWeight(text.font, text.weight))}
                  disabled={!editable}
                  onValueChange={(w) => apply({ weight: Number(w) } as Partial<TextElement>)}
                  options={(family?.weights ?? [400]).map((w) => ({ value: String(w), label: weightName(w) }))}
                />
              </div>
              <div className={styles.row}>
                <label className={styles.colour}>
                  <span>Colour</span>
                  <input type="color" value={text.colour} disabled={!editable} onFocus={onBegin} onChange={(e) => live({ colour: e.target.value } as Partial<TextElement>)} onBlur={onEnd} />
                </label>
                <div role="group" aria-label="Alignment" className={styles.seg}>
                  {(
                    [
                      ['left', AlignLeft],
                      ['center', AlignCenter],
                      ['right', AlignRight],
                    ] as const
                  ).map(([a, Icon]) => (
                    <button key={a} type="button" disabled={!editable} aria-pressed={text.align === a} aria-label={`Align ${a}`} onClick={() => apply({ align: a } as Partial<TextElement>)}>
                      <Icon size={17} aria-hidden />
                    </button>
                  ))}
                </div>
              </div>
              <label className={styles.check}>
                <input type="checkbox" checked={text.fit === 'shrink'} disabled={!editable} onChange={(e) => apply({ fit: e.target.checked ? 'shrink' : 'none' } as Partial<TextElement>)} />
                Shrink text to fit its box
              </label>
              <div className={styles.three}>
                <NumberInput label="Size" unit="pt" value={text.sizePt} min={1} max={1000} step={0.5} disabled={!editable} onBegin={onBegin} onLive={(v) => live({ sizePt: v } as Partial<TextElement>)} onEnd={onEnd} />
                <NumberInput label="Smallest" unit="pt" value={text.minPt} min={1} max={1000} step={0.5} disabled={!editable || text.fit !== 'shrink'} onBegin={onBegin} onLive={(v) => live({ minPt: v } as Partial<TextElement>)} onEnd={onEnd} />
                <NumberInput label="Spacing" unit="em" value={text.trackingEm} min={-0.2} max={1} step={0.01} disabled={!editable} onBegin={onBegin} onLive={(v) => live({ trackingEm: v } as Partial<TextElement>)} onEnd={onEnd} />
              </div>
              {rep && typeof rep.sizePt === 'number' && Math.abs(rep.sizePt - text.sizePt) > 0.05 && (
                <p className={styles.hint}>Shown at {rep.sizePt} pt so it fits.</p>
              )}
              {rep?.overflow && (
                <p className={styles.alert} role="alert">
                  <TriangleAlert size={15} aria-hidden /> This text does not fit its box, even at the smallest size. Shorten it or make the box bigger.
                </p>
              )}
              {rep?.missing && rep.missing.length > 0 && (
                <p className={styles.alert} role="alert">
                  <TriangleAlert size={15} aria-hidden /> This font has no shape for: {rep.missing.join(' ')}. Pick another font or change the text.
                </p>
              )}
            </>
          )}

          {sel.kind === 'image' && (
            <>
              <Button kind="quiet" size="sm" icon={<ImageIcon size={15} aria-hidden />} disabled={!editable} onClick={() => onReplaceImage(sel.id)}>
                {sel.fileId ? 'Replace image' : 'Add image'}
              </Button>
              {rep?.lowResolution && (
                <p className={styles.alert} role="alert">
                  <TriangleAlert size={15} aria-hidden /> At this size the picture is below {Math.round(productDpi / 2)} dpi and may print soft. A larger file or a smaller placement looks better.
                </p>
              )}
            </>
          )}

          <div className={styles.two}>
            <NumberInput label="X" unit="mm" value={sel.xMm} disabled={!editable} onBegin={onBegin} onLive={(v) => live({ xMm: v })} onEnd={onEnd} />
            <NumberInput label="Y" unit="mm" value={sel.yMm} disabled={!editable} onBegin={onBegin} onLive={(v) => live({ yMm: v })} onEnd={onEnd} />
            <NumberInput label="Width" unit="mm" value={sel.widthMm} min={1} disabled={!editable} onBegin={onBegin} onLive={(v) => live({ widthMm: v })} onEnd={onEnd} />
            <NumberInput label="Height" unit="mm" value={sel.heightMm} min={1} disabled={!editable} onBegin={onBegin} onLive={(v) => live({ heightMm: v })} onEnd={onEnd} />
            <NumberInput label="Rotation" unit="°" value={sel.rotationDeg} min={-180} max={180} step={1} disabled={!editable} onBegin={onBegin} onLive={(v) => live({ rotationDeg: v })} onEnd={onEnd} />
          </div>
        </section>
      )}
    </div>
  );
}

const WEIGHT_NAMES: Record<number, string> = { 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold' };
const weightName = (w: number) => WEIGHT_NAMES[w] ?? String(w);
