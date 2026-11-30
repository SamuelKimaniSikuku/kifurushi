"use client";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { updateTripCapacity } from "@/lib/db";
import { useLang } from "@/lib/i18n";
import { capacityCopy } from "@/lib/locales/capacity";
import { tripCapacitySchema } from "@/lib/validation";

export default function TripCapacity({ tripId, totalKg, remainingKg, onChanged, canEdit = true, showBookings = false }: {
 tripId: string; totalKg: number | null | undefined; remainingKg: number | null;
 onChanged: () => void; canEdit?: boolean; showBookings?: boolean;
}) {
 const { lang } = useLang(); const s = capacityCopy[lang]; const inputId = useId();
 const [editing,setEditing] = useState(false), [draft,setDraft] = useState(""), [busy,setBusy] = useState(false), [error,setError] = useState(""), [saved,setSaved] = useState(false);
 const [capacity,setCapacity] = useState({totalKg,remainingKg});
 useEffect(()=>{setCapacity({totalKg,remainingKg});},[totalKg,remainingKg]);
 const valid = capacity.totalKg != null && capacity.remainingKg != null && Number.isFinite(capacity.totalKg) && Number.isFinite(capacity.remainingKg) && capacity.totalKg >= 0 && capacity.remainingKg <= capacity.totalKg;
 const reserved = valid ? Number((capacity.totalKg! - capacity.remainingKg!).toFixed(3)) : null;
 const fmt = (n: number) => `${new Intl.NumberFormat(lang,{maximumFractionDigits:3}).format(n)} kg`;
 async function save(e: React.FormEvent) {
  e.preventDefault(); if(busy || reserved == null) return;
  const parsed = tripCapacitySchema.safeParse(draft);
  if(!parsed.success){setError(s.invalid);return;}
  if(parsed.data < reserved){setError(s.belowReserved);return;}
  setBusy(true);setError("");
  try { const next = await updateTripCapacity(tripId,parsed.data); setCapacity(next);setEditing(false);setSaved(true);onChanged(); }
  catch { setError(s.failed); }
  finally { setBusy(false); }
 }
 return <section aria-label={s.title} className="rounded-xl border border-line bg-white p-4">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-forest">{s.title}</h3>
   {valid && canEdit && !editing && <button type="button" className="min-h-11 text-sm font-semibold text-forest underline underline-offset-2" onClick={()=>{setDraft(String(capacity.totalKg));setError("");setSaved(false);setEditing(true);}}>{s.edit}</button>}
  </div>
  {valid ? <>
   <dl className="mt-3 grid grid-cols-3 gap-2">{[[s.total,capacity.totalKg!],[s.reserved,reserved!],[s.available,capacity.remainingKg!]].map(([label,value])=><div key={label} className="min-w-0"><dt className="text-sm text-muted">{label}</dt><dd className="mt-1 break-words text-lg font-bold text-forest">{fmt(value as number)}</dd></div>)}</dl>
   <p className="mt-3 text-sm text-muted">{s.rule}</p>
  </> : <p className="mt-2 text-sm text-muted">{s.unavailable}</p>}
  {editing && <form onSubmit={save} noValidate className="mt-4 border-t border-line pt-4">
   <label htmlFor={inputId} className="field-label">{s.label}</label>
   <input id={inputId} autoFocus type="number" min="0.5" max="46" step="0.1" inputMode="decimal" className="field max-w-xs" value={draft} onChange={e=>{setDraft(e.target.value);setError("");}} disabled={busy} aria-describedby={`${inputId}-help`} aria-invalid={!!error}/>
   <p id={`${inputId}-help`} className="mt-2 text-sm text-muted">{s.help}</p>
   {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
   <div className="mt-3 flex flex-wrap gap-2"><button className="btn-primary min-h-11" disabled={busy}>{s.save}</button><button type="button" className="btn-ghost min-h-11" disabled={busy} onClick={()=>setEditing(false)}>{s.cancel}</button></div>
  </form>}
  {saved && <p role="status" className="mt-3 text-sm text-success">{s.saved}</p>}
  {showBookings && <Link className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-forest underline" href={`/dashboard/listings?kind=trip&id=${tripId}`}>{s.review}</Link>}
 </section>;
}
