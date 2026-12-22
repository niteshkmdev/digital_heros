/**
 * Job pipeline rules (D70), shared by the server and the screens that show what is possible.
 * Quote, Order, Artwork, Proof, Production, Completed (PRD section 11).
 */
export const STAGES = ['quote', 'order', 'artwork', 'proof', 'production', 'completed'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABELS: Record<Stage, string> = {
  quote: 'Quote',
  order: 'Order',
  artwork: 'Artwork',
  proof: 'Proof',
  production: 'Production',
  completed: 'Completed',
};
export type Flag = 'none' | 'on_hold' | 'cancelled';
export const FLAG_LABELS: Record<Flag, string> = { none: '', on_hold: 'On hold', cancelled: 'Cancelled' };

/** Moves staff with `job: update` may make by hand. Proof to Production only happens through approval. */
const NORMAL: Partial<Record<Stage, Stage[]>> = { order: ['artwork'], production: ['completed'] };

export type MoveKind = 'normal' | 'force' | 'invalid';

/** Any other move between real stages needs `job: force` and a reason. A cart (quote) cannot be moved. */
export function moveKind(from: Stage, to: Stage): MoveKind {
  if (from === to || from === 'quote' || to === 'quote') return 'invalid';
  return NORMAL[from]?.includes(to) ? 'normal' : 'force';
}

/** Moving into these stages needs an approved proof (D30). */
export const needsApproval = (to: Stage) => to === 'production' || to === 'completed';

/**
 * Which rows of a list go on the proof sheet (D68): the first, the last, rows that need attention
 * (two at most, so problems are seen), then evenly spaced rows to fill up to `max`.
 */
export function pickSampleRows(total: number, flagged: number[], max = 6): number[] {
  if (total <= 0) return [];
  const picked = new Set<number>([0, total - 1]);
  for (const f of flagged)
    if (picked.size < Math.min(max, total) && f >= 0 && f < total && [...picked].filter((p) => flagged.includes(p)).length < 2) picked.add(f);
  const want = Math.min(max, total);
  for (let i = 1; picked.size < want && i < want * 4; i++) picked.add(Math.min(total - 1, Math.round((i * (total - 1)) / (want - 1 || 1))));
  // a final fill so small lists always reach `want` rows
  for (let i = 0; picked.size < want && i < total; i++) picked.add(i);
  return [...picked].sort((a, b) => a - b).slice(0, want);
}
