/**
 * Output names (PRD section 7): `OrderID_ProductType_Date_Output`. Until orders exist (section
 * 10) the reference is the start of the design id; then it becomes the order and job number.
 */
const pascal = (slug: string) =>
  slug
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join('');

const yyyymmdd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');

export const designRef = (designId: string) => designId.replace(/-/g, '').slice(0, 8);

/** The folder (and ZIP) name for a run. */
export function runBaseName(input: { ref: string; productSlug: string; at: Date }) {
  return `${input.ref}_${pascal(input.productSlug)}_${yyyymmdd(input.at)}_Output`;
}

/** One file of a run: the single design, or a numbered CSV row (r0001 is the first row). */
export function outputFileName(base: string, kind: 'pdf' | 'png', rowIndex: number | null) {
  return `${base}${rowIndex === null ? '' : `_r${String(rowIndex + 1).padStart(4, '0')}`}.${kind}`;
}
