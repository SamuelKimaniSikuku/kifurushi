import { z } from "zod";
import type { ParcelCategory } from './types';
export { acceptsContents } from "../supabase/functions/_shared/itemCategories";
export const packageTypes = ["envelope", "bag", "small_box", "large_box", "suitcase", "not_sure"] as const;
export const parcelDetailsSchema = z.object({
 itemCount: z.preprocess(v => v == null || v === "" ? null : v, z.coerce.number().int().min(1).max(10000).nullable()),
 packageType: z.enum(packageTypes),
 weightKind: z.enum(["measured", "estimated"]).nullable(),
});
export function weightInKg(value: string, unit: "kg"|"g"): string {
 if (!value.trim()) return "";
 if (unit === "kg") return value;
 const n = Number(value);
 return Number.isFinite(n) ? String(Number((n / 1000).toPrecision(12))) : value;
}
export function displayWeight(kg: number): string { return kg < 1 ? `${Number((kg * 1000).toPrecision(12))} g` : `${kg} kg`; }

/** Suggestions only: the sender must choose them. Never treat a description as a declaration. */
export function suggestCategories(description: string): ParcelCategory[] {
 const text = description.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
 const rules: [ParcelCategory, RegExp][] = [
  ['certificates', /\b(certificates?|certificats?|birth certificate|acte de naissance|cheti|vyeti)\b/],
  ['documents', /\b(documents?|documents? officiels|passport|passports|passeport|nyaraka)\b/],
  ['clothing', /\b(dresses?|clothes|clothing|shirts?|t-shirts?|trousers|vetements?|robes?|pantalons?|nguo|fulana)\b/],
  ['electronics', /\b(laptops?|macbook|ipad|iphones?|phones?|tablets?|computers?|ordinateurs?|telephones?|simu|kompyuta)\b/],
  ['books', /\b(books?|livres?|vitabu|kitabu)\b/],
  ['food', /\b(snacks?|food|biscuits?|chocolate|flour|tea|coffee|aliments?|nourriture|farine|chocolat|cafe|chakula|unga|chai|kahawa)\b/],
  ['shoes', /\b(shoes?|sneakers?|chaussures?|viatu)\b/],
  ['cosmetics', /\b(perfumes?|parfums?|cosmetics?|cosmetiques?|shampoo|shampoing|vipodozi)\b/],
 ];
 return rules.filter(([, pattern]) => pattern.test(text)).map(([category]) => category);
}
