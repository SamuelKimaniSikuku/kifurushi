"use client";
import { useEffect, useRef, useState } from "react";
import { acceptMatchWithCapacity, type MatchDetail } from "@/lib/db";
import { useLang } from "@/lib/i18n";
import { capacityCopy } from "@/lib/locales/capacity";
import { tripCapacitySchema } from "@/lib/validation";
import { displayWeight } from "@/lib/parcelContents";

export default function AcceptWithCapacity({ match, minimum, onClose, onAccepted }: { match:MatchDetail; minimum:number; onClose:()=>void; onAccepted:()=>void }) {
 const {lang}=useLang(),s=capacityCopy[lang]; const dialog=useRef<HTMLDialogElement>(null);
 const [draft,setDraft]=useState(String(minimum)),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{const el=dialog.current;el?.showModal();return()=>el?.close();},[]);
 async function accept(e:React.FormEvent){
  e.preventDefault();if(busy)return;
  const parsed=tripCapacitySchema.safeParse(draft);
  if(!parsed.success || parsed.data<minimum){setError(s.minimumCapacity.replace('{kg}',String(minimum)));return;}
  setBusy(true);setError("");
  try {await acceptMatchWithCapacity(match.id,parsed.data);onAccepted();}
  catch {setError(s.acceptFailed);setBusy(false);}
 }
 return <dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)onClose();}} aria-labelledby={`capacity-title-${match.id}`} className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-line bg-white p-5 text-ink shadow-xl backdrop:bg-black/40">
  <h2 id={`capacity-title-${match.id}`} className="text-xl font-bold text-forest">{s.confirmTitle}</h2>
  <p className="mt-3 text-muted">{s.confirmHelp}</p>
  <p className="mt-3 font-semibold text-forest">{s.parcel}: {displayWeight(match.parcelWeightKg!)}</p>
  <form className="mt-4" noValidate onSubmit={accept}>
   <label htmlFor={`accept-capacity-${match.id}`} className="field-label">{s.label}</label>
   <input autoFocus id={`accept-capacity-${match.id}`} className="field" type="number" min={minimum} max="46" step="0.1" inputMode="decimal" value={draft} disabled={busy} onChange={e=>{setDraft(e.target.value);setError("");}} aria-describedby={`accept-help-${match.id}`} aria-invalid={!!error}/>
   <p id={`accept-help-${match.id}`} className="mt-2 text-sm text-muted">{s.help}</p>
   {error&&<p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
   <div className="mt-5 flex flex-wrap gap-2"><button className="btn-primary min-h-11" disabled={busy}>{s.confirmAccept}</button><button type="button" className="btn-ghost min-h-11" disabled={busy} onClick={onClose}>{s.cancel}</button></div>
  </form>
 </dialog>;
}
