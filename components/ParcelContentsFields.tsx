"use client";
import { BookOpen, FileText, HelpCircle, Luggage, Mail, Package, PackageOpen, Shirt, ShoppingBag } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { ParcelCategory } from "@/lib/types";
import { categoryNames, parcelContentsCopy } from "@/lib/locales/parcelContents";
import { acceptsContents, packageTypes } from "@/lib/parcelContents";

const packageIcons = { envelope: Mail, bag: ShoppingBag, small_box: Package, large_box: PackageOpen, suitcase: Luggage, not_sure: HelpCircle };
const examples = [
 { label: "exampleCertificate", category: "certificates", packaging: "envelope", Icon: FileText },
 { label: "exampleClothes", category: "clothing", packaging: "bag", Icon: Shirt },
 { label: "exampleBooks", category: "books", packaging: "small_box", Icon: BookOpen },
] as const;

export default function ParcelContentsFields({ categories, onCategories, description, onDescription, itemCount, packageType, onDetails, error, prefix = "", acceptedCategories }: {
 categories: ParcelCategory[]; onCategories: (cats: ParcelCategory[]) => void;
 description: string; onDescription: (v: string) => void; itemCount: string; packageType: string;
 onDetails: (key: "itemCount"|"packageType", value: string) => void; error?: string; prefix?: string;
 acceptedCategories?: ParcelCategory[];
}) {
 const {lang} = useLang(); const s = parcelContentsCopy[lang]; const names = categoryNames[lang];
 const hint = categories.some(c => c === "certificates" || c === "documents") ? s.documentHint : categories.includes("food") ? s.foodHint : categories.includes("electronics") ? s.electronicsHint : categories.includes("cosmetics") ? s.liquidHint : s.hint;
 const canUseExample = !description.trim() && !categories.length && !itemCount && !packageType;
 const availableExamples = examples.filter(example => !acceptedCategories || acceptsContents(acceptedCategories, [example.category]));
 const chosenPackage = packageTypes.find(p => p === packageType);
 return <div id={`${prefix}parcel-contents-fields`} className="space-y-5">
  {canUseExample && availableExamples.length > 0 && <div className="rounded-xl bg-sand p-4">
   <p className="font-semibold text-forest">{s.examples}</p><p className="mt-1 text-sm text-muted">{s.exampleHelp}</p>
   <div className="mt-3 flex flex-wrap gap-2">{availableExamples.map(({label,category,packaging,Icon}) => <button key={label} type="button" className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-left text-sm text-forest hover:border-forest" onClick={() => {
    onDescription(s[label]); onCategories([category]); onDetails("packageType",packaging);
    document.getElementById(`${prefix}description`)?.focus({preventScroll:true});
   }}><Icon size={18} aria-hidden/><span><span className="block font-semibold">{s[label]}</span><span className="block text-muted">{s[packaging]}</span></span></button>)}</div>
  </div>}
  <div><label className="field-label" htmlFor={`${prefix}description`}>{s.contents}</label>
   <textarea id={`${prefix}description`} className="field min-h-[88px]" rows={2} maxLength={400} value={description} onChange={e => onDescription(e.target.value)} placeholder={hint} aria-describedby={`${prefix}contents-help`} />
   <p id={`${prefix}contents-help`} className="mt-2 text-sm text-muted">{s.nameHelp} {hint}</p>
  </div>
  <fieldset id={`${prefix}packageType`} tabIndex={-1} className="rounded-xl focus-visible:ring-2 focus-visible:ring-leaf">
   <legend className="field-label">{s.package}</legend><p className="mb-3 text-sm text-muted">{s.packageHelp}</p>
   <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{packageTypes.map(p => {
    const Icon=packageIcons[p];
    return <label key={p} className="relative cursor-pointer">
     <input type="radio" name={`${prefix}packaging`} value={p} checked={packageType===p} onChange={() => onDetails("packageType",p)} className="peer sr-only"/>
     <span className={`flex h-full min-h-20 flex-col items-center justify-center gap-1 rounded-xl border p-3 text-center text-sm peer-focus-visible:ring-2 peer-focus-visible:ring-leaf peer-focus-visible:ring-offset-2 ${packageType===p ? "border-forest bg-success-bg font-semibold text-forest" : "border-line bg-white text-ink hover:border-forest"}`}>
      <Icon size={23} aria-hidden/><span>{s[p]}</span>{p==='bag'&&<span className="text-xs font-normal text-muted">{s.bagHelp}</span>}
     </span>
    </label>;
   })}</div>
  </fieldset>
  <fieldset id={`${prefix}cats`} tabIndex={-1} className="rounded-xl focus-visible:ring-2 focus-visible:ring-leaf" aria-describedby={error ? `${prefix}contents-error` : undefined}>
   <legend className="field-label">{s.categories}</legend><p className="mb-3 text-sm text-muted">{s.categoryHelp}</p>
   <div className="flex flex-wrap gap-2">{(Object.keys(names) as ParcelCategory[]).map(c => <button key={c} type="button" aria-pressed={categories.includes(c)} onClick={() => onCategories(categories.includes(c) ? categories.filter(x => x !== c) : [...categories,c])} className={`min-h-11 rounded-full border px-3 py-2 text-sm font-medium ${categories.includes(c) ? "border-forest bg-forest text-white" : "border-line-strong bg-white text-ink"}`}>{names[c]}</button>)}</div>
  </fieldset>
  <div className="max-w-xs"><label className="field-label" htmlFor={`${prefix}itemCount`}>{s.count}</label><input className="field" id={`${prefix}itemCount`} type="number" min="1" max="10000" step="1" inputMode="numeric" value={itemCount} onChange={e => onDetails("itemCount",e.target.value)} /></div>
  {description.trim() && chosenPackage && <div className="rounded-xl border border-line bg-sand/50 p-4" aria-label={s.preview}>
   <p className="text-sm text-muted">{s.preview}</p><p className="mt-1 break-words font-semibold text-forest">{description}</p>
   <p className="mt-1 text-sm text-muted">{s[chosenPackage]}{Number.isInteger(Number(itemCount))&&Number(itemCount)>0 ? ` · ${s.items(Number(itemCount))}` : ''}</p>
  </div>}
  <p className="text-sm text-muted">{s.senderNote}</p>
  {error && <p role="alert" id={`${prefix}contents-error`} className="field-error">{error}</p>}
 </div>;
}
