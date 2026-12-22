import 'server-only';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { GstinSchema } from '@/lib/checkout';
import { conflict, notFound } from '@/server/api/errors';
import { db, tables } from '@/server/db';

const { setting, settingsList, settingsListItem } = tables;
type Actor = { id: string };

/* ---------- business details (D86): on invoices and in emails ---------- */

export const BusinessSchema = z.object({
  name: z.string().trim().min(1, 'Enter the business name.').max(120),
  supportEmail: z.union([z.literal(''), z.email('Enter a valid email address.').max(254)]).default(''),
  gstin: z
    .union([GstinSchema, z.literal('')])
    .optional()
    .transform((v) => v || null),
  invoiceAddress: z.string().trim().max(400).default(''),
});
export type Business = z.infer<typeof BusinessSchema>;

export async function getBusiness(): Promise<Business> {
  const [row] = await db().select().from(setting).where(eq(setting.key, 'business'));
  const v = (row?.value ?? {}) as Partial<Business>;
  return { name: v.name ?? 'PressHouse', supportEmail: v.supportEmail ?? '', gstin: v.gstin ?? null, invoiceAddress: v.invoiceAddress ?? '' };
}

export async function saveBusiness(actor: Actor, input: Business) {
  await db()
    .insert(setting)
    .values({ key: 'business', value: input, updatedBy: actor.id })
    .onConflictDoUpdate({ target: setting.key, set: { value: input, updatedBy: actor.id } });
  return getBusiness();
}

/* ---------- reusable lists: materials, ink colours, finishes (D20) ---------- */

export const ListSchema = z.object({ name: z.string().trim().min(1, 'Enter a name.').max(60) });
export const ItemSchema = z.object({ label: z.string().trim().min(1, 'Enter a name.').max(80) });

/** A short key from a name, for the list's address: "Ink colours" becomes "ink-colours". */
const keyOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'list';

export async function listLists() {
  const lists = await db().select().from(settingsList).orderBy(asc(settingsList.name));
  const items = await db().select().from(settingsListItem).orderBy(asc(settingsListItem.sort), asc(settingsListItem.label));
  return {
    lists: lists.map((l) => ({ id: l.id, key: l.key, name: l.name, items: items.filter((i) => i.listId === l.id).map((i) => ({ id: i.id, label: i.label })) })),
  };
}

const taken = () => conflict('That name is already in this list.', 'duplicate');

export async function createList(input: z.infer<typeof ListSchema>) {
  try {
    await db()
      .insert(settingsList)
      .values({ key: keyOf(input.name), name: input.name });
  } catch {
    throw conflict('A list with that name already exists.', 'duplicate');
  }
  return listLists();
}

export async function addItem(listId: string, input: z.infer<typeof ItemSchema>) {
  const [l] = await db().select().from(settingsList).where(eq(settingsList.id, listId));
  if (!l) throw notFound('That list was not found.');
  const existing = await db().select({ sort: settingsListItem.sort }).from(settingsListItem).where(eq(settingsListItem.listId, listId));
  try {
    await db()
      .insert(settingsListItem)
      .values({ listId, label: input.label, sort: Math.max(-1, ...existing.map((e) => e.sort)) + 1 });
  } catch {
    throw taken();
  }
  return listLists();
}

export async function renameItem(itemId: string, input: z.infer<typeof ItemSchema>) {
  const rows = await db()
    .update(settingsListItem)
    .set({ label: input.label })
    .where(eq(settingsListItem.id, itemId))
    .returning({ id: settingsListItem.id })
    .catch(() => {
      throw taken();
    });
  if (!rows[0]) throw notFound('That entry was not found.');
  return listLists();
}

export async function removeItem(itemId: string) {
  const rows = await db().delete(settingsListItem).where(eq(settingsListItem.id, itemId)).returning({ id: settingsListItem.id });
  if (!rows[0]) throw notFound('That entry was not found.');
  return listLists();
}
