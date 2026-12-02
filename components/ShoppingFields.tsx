'use client';
import { ShoppingSteps } from './ShoppingGuide';
import { ShoppingVerificationExplanation } from './ShoppingVerificationNotice';
import { shoppingGuideCopy } from '@/lib/locales/shoppingGuide';
import { useLang } from '@/lib/i18n';
import { shoppingCopy } from '@/lib/locales/shopping';
import type { PurchaseMode } from '@/lib/shopping';
export function ShoppingParcelFields({mode,url,onMode,onUrl,error}:{mode:PurchaseMode;url:string;onMode:(v:PurchaseMode)=>void;onUrl:(v:string)=>void;error?:string}) {
 const {lang}=useLang(),s=shoppingCopy[lang];
 return <fieldset className="mb-6 space-y-3"><legend className="mb-2 font-semibold text-forest">{s.choice}</legend><div className="grid gap-2 sm:grid-cols-2">{(['parcel','online_purchase'] as const).map(v=><label key={v} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm font-semibold ${mode===v?'border-forest bg-success-bg text-forest':'border-line'}`}><input type="radio" name="purchaseMode" value={v} checked={mode===v} onChange={()=>onMode(v)} />{v==='parcel'?s.parcel:s.online}</label>)}</div>{mode==='online_purchase'&&<div className="space-y-3 rounded-xl bg-sand p-4"><p className="text-sm">{s.intro}</p><details className="text-sm"><summary className="cursor-pointer font-semibold text-forest underline underline-offset-4">{shoppingGuideCopy[lang].how}</summary><div className="mt-4"><ShoppingSteps /></div><p className="mt-3 text-muted">{shoppingGuideCopy[lang].handover}</p><p className="mt-2 text-muted">{shoppingGuideCopy[lang].payment}</p></details><label htmlFor="productUrl" className="field-label">{s.link}</label><input id="productUrl" type="url" inputMode="url" maxLength={2000} className="field" value={url} placeholder="https://…" onChange={e=>onUrl(e.target.value)} aria-invalid={!!error} aria-describedby="product-link-hint"/><p id="product-link-hint" className="text-xs text-muted">{s.linkHint}</p><p className="text-sm font-medium text-forest">{s.wait}</p>{error&&<p role="alert" className="field-error">{error}</p>}</div>}</fieldset>;
}
export function ShoppingTripFields({enabled,date,departDate,onEnabled,onDate,error}:{enabled:boolean;date:string;departDate:string;onEnabled:(v:boolean)=>void;onDate:(v:string)=>void;error?:string}){
 const {lang}=useLang(),s=shoppingCopy[lang];
 const departure = Date.parse(departDate + 'T12:00:00Z');
 const max = Number.isFinite(departure) ? new Date(departure - 86400000).toISOString().slice(0,10) : undefined;
 return <div id="shopping" className="my-6 rounded-xl border border-line p-4"><label className="flex cursor-pointer items-start gap-3 font-semibold text-forest"><input type="checkbox" className="mt-1" checked={enabled} onChange={e=>onEnabled(e.target.checked)}/>{s.optIn}</label><p className="mt-2 text-xs text-muted">{s.verificationOptIn}</p><ShoppingVerificationExplanation />{enabled&&<div className="mt-3 space-y-2"><label htmlFor="shoppingReceiveBy" className="field-label">{s.deadline}</label><input id="shoppingReceiveBy" className="field max-w-sm" type="date" min={new Date().toISOString().slice(0,10)} max={max} value={date} onChange={e=>onDate(e.target.value)}/><p className="text-xs text-muted">{s.deadlineHint}</p>{error&&<p role="alert" className="field-error">{error}</p>}</div>}</div>;
}
