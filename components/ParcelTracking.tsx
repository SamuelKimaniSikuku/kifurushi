"use client";
import { useState } from 'react';
import { MessageSquare, Package, ArrowRight } from 'lucide-react';
import type { MatchDetail } from '@/lib/db';
import { useLang } from '@/lib/i18n';
import { trackingCopy } from '@/lib/locales/tracking';
import { filterTrackedParcels, trackingStage, type TrackingFilter } from '@/lib/parcelTracking';
import { deliveryPath } from '@/lib/deliveryReturn';
import { displayWeight } from '@/lib/parcelContents';
import { ParcelProgress } from './ParcelJourney';
export default function ParcelTracking({matches,initialFilter='active'}:{matches:MatchDetail[];initialFilter?:TrackingFilter}) {
 const {lang}=useLang(),s=trackingCopy[lang];
 const [filter,setFilter]=useState<TrackingFilter>(initialFilter);
 const parcels=filterTrackedParcels(matches,filter);
 return <div>
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-xl font-bold text-forest">{s.tracking}</h2><div className="flex gap-1 rounded-xl border border-line bg-white p-1">
   {(['active','moving','completed'] as const).map(f=><button type="button" key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)} className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${filter===f?'bg-forest text-white':'text-muted'}`}>{s[f]} <span className="text-xs">{filterTrackedParcels(matches,f).length}</span></button>)}
  </div></div>
  <div className="grid gap-4 md:grid-cols-2">{parcels.map(m=><article key={m.id} className="card flex flex-col gap-4 p-5">
   <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words font-bold text-forest">{m.parcelTitle||s.parcel}</h3><p className="mt-1 text-sm text-muted">{m.route}{m.parcelWeightKg!=null?` · ${displayWeight(m.parcelWeightKg)}`:''}</p></div><span className={`max-w-[45%] rounded-lg px-2 py-1 text-xs font-semibold ${trackingStage(m)==='problem'?'bg-warn-bg text-warn':'bg-success-bg text-forest'}`}>{s[trackingStage(m)]}</span></div>
   <p className="text-sm text-muted">{m.role==='traveler'?s.carrying:s.sending} <span className="font-medium text-ink">{m.counterpartyName}</span></p>
   {!['problem','closed'].includes(trackingStage(m))&&<ParcelProgress match={m}/>}
   {!!m.journey?.length&&<p className="text-xs text-muted">{s.reported} · {new Date(m.journey.at(-1)!.createdAt).toLocaleString(lang,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</p>}
   <div className="mt-auto flex flex-wrap gap-2"><a href={deliveryPath(m.id)} className="btn-primary min-h-11 text-sm">{s.track}<ArrowRight size={16} aria-hidden/></a><a href={deliveryPath(m.id,'messages')} className="btn-ghost min-h-11 text-sm"><MessageSquare size={16} aria-hidden/>{s.openChat}</a></div>
  </article>)}</div>
  {!parcels.length&&<div className="card p-8 text-center"><Package size={28} className="mx-auto mb-3 text-leaf" aria-hidden/><p className="font-semibold text-forest">{s.empty}</p><p className="mt-2 text-sm text-muted">{s.emptyHint}</p><a href="/dashboard#deliveries" className="btn-primary mt-4">{s.chats}</a></div>}
 </div>;
}
