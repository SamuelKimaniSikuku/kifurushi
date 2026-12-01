import { z } from 'zod';
import { purchaseModes } from './shopping';
import { CATEGORY_LABELS, type ParcelCategory } from './types';

export const parcelDraftKey = (userId: string) => `kifurushi.parcel-draft.v1.${userId}`;
export const emptyParcelForm = () => ({ fromCountry: '', fromCity: '', toCountry: '', toCity: '', neededBy: '', weightKg: '', description: '', budgetUsd: '' });
const text = z.string().max(400);
const schema = z.object({
 version: z.literal(1), savedAt: z.number(), step: z.number().int().min(0).max(2),
 form: z.object({ fromCountry: text, fromCity: text, toCountry: text, toCity: text, neededBy: text, weightKg: text, description: text, budgetUsd: text }),
 shopping: z.object({purchaseMode:z.enum(purchaseModes),productUrl:z.string().max(2000)}).default({purchaseMode:'parcel',productUrl:''}),
 details: z.object({ itemCount: text, packageType: text }),
 categories: z.array(z.custom<ParcelCategory>(v => typeof v === 'string' && Object.hasOwn(CATEGORY_LABELS, v))).max(12),
 weightKind: z.enum(['measured', 'estimated']),
});
export type ParcelDraft = z.infer<typeof schema>;
// Text only, scoped to the signed-in member. Never persist photos or an attestation.
export function readParcelDraft(raw: string | null, now = Date.now()): ParcelDraft | null {
 try {
  const parsed = schema.safeParse(JSON.parse(raw ?? 'null'));
  if (!parsed.success || parsed.data.savedAt > now || now - parsed.data.savedAt > 7 * 86400000) return null;
  return parsed.data;
 } catch { return null; }
}
export function hasParcelDraft(draft: Pick<ParcelDraft, 'form' | 'details' | 'categories'>): boolean {
 return [draft.form.description, draft.form.weightKg, draft.form.budgetUsd].some(v => v.trim()) || Object.values(draft.details).some(v => v.trim()) || draft.categories.length > 0;
}
