"use client";
import Link from 'next/link';
import { useState } from 'react';
import { Check, Package, Plane } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { trackingCopy } from '@/lib/locales/tracking';
import { nextJourneyStage, trackingStage, type TrackingStage } from '@/lib/parcelTracking';
import { reportParcelJourney, advanceMatch, deliverNow, type MatchDetail } from '@/lib/db';

export function ParcelProgress({match}:{match:MatchDetail}) {
 const {lang}=useLang(),s=trackingCopy[lang],stage=trackingStage(match);
 const stages:TrackingStage[]=['accepted','collected','in_transit','arrived','delivered'];
 const index=stages.indexOf(stage);
 return <ol aria-label={s.journey} className="grid grid-cols-5 gap-1 sm:gap-2">
  {stages.map((key,i)=><li key={key} aria-current={i===index?'step':undefined}>
   <div className={`h-1.5 rounded-full ${i<=index?'bg-leaf':'bg-sand-deep'}`}/>
   <p className={`mt-2 break-words text-[10px] sm:text-xs ${i===index?'font-bold text-forest':'text-muted'}`}>{s[key]}</p>
  </li>)}
 </ol>;
}
export default function ParcelJourney({match,held,onChanged}:{match:MatchDetail;held:boolean;onChanged:()=>void}) {
 const {lang}=useLang(),s=trackingCopy[lang],stage=trackingStage(match),next=nextJourneyStage(match);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 const pendingChecks=['accepted','escrow_paid'].includes(match.status);
 const last=match.journey?.at(-1);
 return <section aria-label={s.journey} className="rounded-xl border border-line bg-white p-4">
  <div className="mb-4 flex items-start gap-3"><span className="rounded-xl bg-success-bg p-2 text-forest">{stage==='delivered'?<Check size={22} aria-hidden/>:stage==='in_transit'?<Plane size={22} aria-hidden/>:<Package size={22} aria-hidden/>}</span><div><h3 className="font-bold text-forest">{s[stage]}</h3><p className="text-xs text-muted">{last?s.reported:s.journey}{last?` · ${new Date(last.createdAt).toLocaleString(lang,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}`:''}</p></div></div>
  <ParcelProgress match={match}/>
  <p className="mt-3 text-xs text-muted">{s.manual}</p>
  {held?<p role="status" className="mt-3 text-sm text-warn">{s.held}</p>:next?<div className="mt-4">
   {next==='collected'&&<p className="mb-3 text-sm text-muted">{s.recordHint}</p>}
   {match.travelerVerified?<button type="button" className="btn-primary min-h-11" disabled={busy} onClick={async()=>{
    if(busy)return;setBusy(true);setError('');setSaved(false);
    try {
     // Once checks have cleared, keep the existing guarded delivery/code flow.
     if(next==='in_transit' && match.status==='picked_up') await advanceMatch(match.id);
     else if(next==='arrived' && ['picked_up','in_transit'].includes(match.status)) await deliverNow(match.id);
     else await reportParcelJourney(match.id,next);
     setSaved(true);onChanged();
    } catch {setError(s.failed);} finally {setBusy(false);}
   }}>{busy?s.saving:next==='collected'?s.collectAction:next==='in_transit'?s.transitAction:s.arriveAction}</button>:<Link href={`/verify?next=${encodeURIComponent(`/dashboard#delivery-${match.id}`)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-forest underline">{s.verify}</Link>}
  </div>:stage==='arrived'?<p className="mt-4 text-sm text-muted">{s.awaiting}</p>:stage==='delivered'?<p className="mt-4 text-sm text-muted">{s.confirmed}</p>:stage==='accepted'&&match.role==='sender'?<p className="mt-4 text-sm text-muted">{s.waiting}</p>:null}
  {pendingChecks&&last&&stage!=='delivered'&&<p className="mt-3 rounded-lg bg-warn-bg p-3 text-xs text-warn">{s.pendingChecks}</p>}
  {saved&&<p role="status" className="mt-3 text-sm text-forest">{s.saved}</p>}
  {error&&<p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
 </section>;
}
