"use client";
import { helpCopy } from '@/lib/locales/help';
import { inboxCopy } from '@/lib/locales/inbox';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, Package } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLang } from '@/lib/i18n';
import { bookingCopy } from '@/lib/locales/booking';
import { engagementCopy } from '@/lib/locales/engagement';
import { deliveryReturnCopy } from '@/lib/locales/deliveryReturn';
import { AGREEMENT_CURRENCIES, agreementMessage } from '@/lib/deliveryAgreement';
import { formatBookingDate, validBookingDates, chooseHandover, type DeliveryBookingSummary, type DeliveryOffer as Offer } from '@/lib/deliveryOffers';
import { recordDeliveryEngagement } from '@/lib/deliveryEngagement';
import { bookingReturnUrl, deliveryPath, type DeliveryAction } from '@/lib/deliveryReturn';
import { journeyCopy } from '@/lib/locales/journey';
import type { MatchDetail } from '@/lib/db';
import { displayWeight } from '@/lib/parcelContents';
import AgreedFee from './AgreedFee';
import { trackingCopy } from '@/lib/locales/tracking';

/** One compact booking card; detailed terms stay in an accessible dialog. */
export default function DeliveryOffer({match,myUserId,paused,refreshKey,action,actionHref,onChanged,onHandoverReady,openRequest=0,whatsappUrl,onAccept,acceptDisabled=false,compact=false}:{
 match:MatchDetail;myUserId:string;paused:boolean;refreshKey:string;action:DeliveryAction;actionHref:string;
 onChanged:()=>void;onHandoverReady:()=>void;openRequest?:number;whatsappUrl?:string;
 onAccept?:()=>void;acceptDisabled?:boolean;compact?:boolean;
}) {
 const {lang}=useLang(),s=bookingCopy[lang],e=engagementCopy[lang],r=deliveryReturnCopy[lang],j=journeyCopy[lang];
 const locale=lang==='fr'?'fr-FR':lang==='sw'?'sw-KE':'en-GB';
 const [summary,setSummary]=useState<DeliveryBookingSummary|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [editing,setEditing]=useState(false),[viewing,setViewing]=useState(false),[linkNotice,setLinkNotice]=useState('');
 const [fee,setFee]=useState(''),[currency,setCurrency]=useState<string>('EUR'),[handover,setHandover]=useState('');
 const [collection,setCollection]=useState(''),[delivery,setDelivery]=useState(''),[previous,setPrevious]=useState<string|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const submission=useRef<{key:string;id:string}|null>(null),live=useRef(true);
 const returned=useRef(false),openedWhatsapp=useRef(false),leftPage=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 useEffect(()=>{if(viewing)dialog.current?.showModal();else dialog.current?.close();},[viewing]);
 const refresh=useCallback(async()=>{
  const {data,error}=await supabase.rpc('delivery_booking_summary',{p_match:match.id});
  if(!live.current)return;
  if(error||!data||!Array.isArray(data.offers))throw new Error('load');
  setSummary(data);
  if(data.offers.some((o:Offer)=>o.status==='accepted'))setEditing(false);
 },[match.id]);
 useEffect(()=>{refresh().catch(()=>{if(live.current)setError(e.failed);});},[refresh,refreshKey,match.status,e.failed]);
 useEffect(()=>{
  void recordDeliveryEngagement(match.id,'viewed');
  const recordReturn=()=>{
   if(document.visibilityState!=='visible') { if(openedWhatsapp.current)leftPage.current=true; return; }
   const params=new URLSearchParams(window.location.search);
   if(!returned.current&&(params.get('via')==='whatsapp'||(openedWhatsapp.current&&leftPage.current))){
    returned.current=true;void recordDeliveryEngagement(match.id,'whatsapp_returned');
    if(params.get('via')==='whatsapp'){
     params.delete('via');const query=params.toString();
     window.history.replaceState(window.history.state,'',window.location.pathname+(query?'?'+query:'')+window.location.hash);
    }
    void refresh().catch(()=>{});
   }
  };
  recordReturn();document.addEventListener('visibilitychange',recordReturn);
  return()=>document.removeEventListener('visibilitychange',recordReturn);
 },[match.id,refresh]);
 const offers=summary?.offers,current=offers?.find(o=>o.status==='pending'||o.status==='accepted');
 const writable=match.status==='accepted'&&!paused;
 const simpleBooking=writable && summary!=null && offers?.length===0;
 const past=offers?.filter(o=>o.id!==current?.id)??[];
 const money=(o:Offer)=>new Intl.NumberFormat(locale,{style:'currency',currency:o.currency,currencyDisplay:'code'}).format(o.amount);
 const today=new Date().toISOString().slice(0,10);
 const date=(value?:string|null)=>formatBookingDate(value,locale)||e.noDate;
 function edit(){
  setPrevious(current?.status==='pending'?current.id:null);setFee(current?String(current.amount):'');setCurrency(current?.currency??'EUR');setHandover(current?.handover??'');
  setCollection(current?.collection_date??'');setDelivery(current?.delivery_date??'');
  setError('');setEditing(true);setViewing(true);submission.current=null;
 }
 function openAgreement(){if(writable&&summary&&!current)edit();else{setEditing(false);setViewing(true);}}
 const lastOpenRequest=useRef(openRequest);
 useEffect(()=>{if(openRequest!==lastOpenRequest.current){lastOpenRequest.current=openRequest;openAgreement();}}); // Opens only on a deliberate parent action.
 async function act(work:()=>PromiseLike<{data:unknown;error:unknown}>){
  if(busy)return;setBusy(true);setError('');
  try{
   const {data,error}=await work();if(error||!Array.isArray(data))throw error??new Error('response');
   if(!live.current)return;
   setSummary(prev=>prev?{...prev,offers:data}:prev);setEditing(false);setViewing(false);onChanged();
  }catch{if(live.current){setError(s.failed);await refresh().catch(()=>{});}}
  finally{if(live.current)setBusy(false);}
 }
 function recordWhatsapp(){openedWhatsapp.current=true;leftPage.current=false;returned.current=false;void recordDeliveryEngagement(match.id,'whatsapp_opened');}
 async function prepareHandover(){
  if(busy||!simpleBooking)return;setBusy(true);setError('');
  try {const {error}=await supabase.rpc('advance_match',{p_match_id:match.id});if(error)throw error;onChanged();onHandoverReady();}
  catch {setError(s.failed);await refresh().catch(()=>{});}
  finally {setBusy(false);}
 }
 const handoverChoices=[j.airport,j.city,j.local];
 const primary=action==='agree'&&current?.status==='pending'&&current.proposer_id===myUserId?s.reviewOfferButton:r.actions[action];
 return <section aria-label={e.summary} className="shrink-0 border-b border-line bg-sand/50 px-4 py-3 text-sm">
  <div className="flex items-start justify-between gap-3">
   <div className="min-w-0 flex-1"><p className="flex items-center gap-2 font-semibold text-forest"><Package size={16} className="shrink-0" aria-hidden/><span className="truncate" title={summary?.contents}>{summary?.contents||e.parcel}</span></p>
    <p className="mt-1 text-muted">{summary?.weight_kg!=null?displayWeight(summary.weight_kg):match.parcelWeightKg!=null?displayWeight(match.parcelWeightKg):summary?s.unknown:e.loading}</p></div>
   <div className="shrink-0 text-right"><p className="font-semibold text-forest">{current?.status==='accepted'?money(current):current?money(current):match.status==='accepted'?e.accepted:match.status==='requested'?e.feePending:e.feeNotRecorded}</p><p className="mt-1 text-xs text-muted">{current?.status==='pending'?s.pending:''}</p></div>
  </div>
  {!compact&&<>
  <AgreedFee offer={current} lang={lang}/>
  {current?.collection_date&&<p className="mt-1 text-xs text-muted">{e.collection}: {date(current.collection_date)}{current.delivery_date?` · ${e.delivery}: ${date(current.delivery_date)}`:''}</p>}
  {!current?.collection_date&&current?.delivery_date&&<p className="mt-1 text-xs text-muted">{e.delivery}: {date(current.delivery_date)}</p>}
  {current?.handover && <p className="mt-2 whitespace-pre-wrap break-words text-sm"><span className="font-medium text-forest">{current.status === 'accepted' ? j.arrangement : j.proposedArrangement}: </span>{current.handover}</p>}
  <p className="mt-3 text-xs font-semibold text-muted">{j.nextStep}</p>
  </>}
  {compact&&(!!match.journey?.length||(match.status!=='requested'&&match.status!=='accepted'))?<div className="mt-2 flex flex-wrap items-center gap-x-4">
    <a href={deliveryPath(match.id)} className="inline-flex min-h-11 items-center font-semibold text-forest underline">{trackingCopy[lang].track} →</a>
    <button type="button" className="min-h-11 text-xs text-muted underline" onClick={openAgreement}>{trackingCopy[lang].bookings}</button>
  </div>:<>  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
   {action==='respond'&&onAccept?<><p className="w-full text-muted">{helpCopy[lang].requestHelp}</p><button type="button" className="btn-primary min-h-11 text-sm" disabled={acceptDisabled} onClick={onAccept}>{helpCopy[lang].accept}</button></>:simpleBooking?<><p className="w-full text-muted">{e.acceptedHelp}</p><button type="button" disabled={busy} className="btn-primary min-h-11 text-sm" onClick={prepareHandover}>{e.prepareHandover}</button></>:action==='waiting'?<p className="w-full text-muted">{j.waiting}</p>:action==='agree'&&!paused?<button type="button" disabled={!summary} className="btn-primary min-h-11 text-sm" onClick={openAgreement}>{primary}</button>:<a href={actionHref} className="btn-primary min-h-11 text-sm">{primary}</a>}
  </div>
</>}
  <details className="mt-1"><summary className="inline-flex min-h-11 cursor-pointer items-center text-xs font-medium text-forest underline underline-offset-2">{helpCopy[lang].options}</summary><div className="flex flex-wrap gap-x-4 gap-y-1">
   <a href={deliveryPath(match.id)} className="inline-flex min-h-11 items-center text-forest underline underline-offset-2">{inboxCopy[lang].details}</a>
   <button type="button" className="min-h-11 font-medium text-forest underline underline-offset-2" onClick={()=>{if(simpleBooking)edit();else{setEditing(false);setViewing(true);}}}>{simpleBooking?e.addDetails:e.details}</button>
   {whatsappUrl&&<a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-forest underline underline-offset-2" onClick={recordWhatsapp}><MessageSquare size={16} aria-hidden/>WhatsApp</a>}
   <button type="button" className="min-h-11 text-forest underline underline-offset-2" onClick={()=>navigator.clipboard.writeText(bookingReturnUrl(match.id)).then(()=>setLinkNotice(j.copied)).catch(()=>setLinkNotice(j.copyFailed))}>{j.copyBooking}</button>
  </div><p className="mt-1 text-xs text-muted">{j.returnHint}</p></details>
  {linkNotice&&<p role="status" className="mt-1 text-xs text-forest">{linkNotice}</p>}
  {!summary&&!error&&<p role="status" className="text-xs text-muted">{e.loading}</p>}
  {current?.status==='pending'&&current.proposer_id===myUserId&&<p className="mt-1 text-xs text-muted">{s.waiting}</p>}
  {!viewing&&error&&<p role="alert" className="mt-2 text-danger">{error} <button type="button" disabled={busy} className="min-h-11 underline" onClick={()=>refresh().then(()=>setError('')).catch(()=>setError(e.failed))}>{s.retry}</button></p>}
  <dialog ref={dialog} onCancel={event=>{if(busy)event.preventDefault();else{setViewing(false);setEditing(false);}}} onClose={()=>{setViewing(false);setEditing(false);}} className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-line bg-white p-5 text-ink shadow-xl backdrop:bg-black/40" aria-label={e.summary}>
   <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-lg font-semibold text-forest">{e.summary}</h2><button type="button" disabled={busy} className="btn-ghost min-h-11" onClick={()=>setViewing(false)}>{s.close}</button></div>
   <p className="font-medium">{match.route}</p><p className="mt-1 break-words">{summary?.contents}{summary?.weight_kg!=null?` · ${displayWeight(summary.weight_kg)}`:''}</p>
   <AgreedFee offer={current} lang={lang}/>
   {current&&!editing?<div className="mt-4 rounded-xl bg-sand p-4">
    <p className="font-semibold text-forest">{current.status==='accepted'?s.agreed:s.pending} · {money(current)}</p>
    <p className="mt-2 whitespace-pre-wrap break-words">{current.handover}</p>
    <dl className="mt-3 grid grid-cols-2 gap-3"><div><dt className="text-muted">{e.collection}</dt><dd className="mt-1 font-medium">{date(current.collection_date)}</dd></div><div><dt className="text-muted">{e.delivery}</dt><dd className="mt-1 font-medium">{date(current.delivery_date)}</dd></div></dl>
    <p className="mt-3 text-muted">{s.direct}</p>
    {current.status==='accepted'?<p className="mt-2 font-medium text-forest">{s.recorded}</p>:<>
     <p className="mt-2 text-muted">{current.proposer_id===myUserId?s.waiting:s.received}</p>
     {writable&&<div className="mt-3 flex flex-wrap gap-2">
      {current.proposer_id!==myUserId&&<button type="button" disabled={busy} className="btn-primary min-h-11" onClick={()=>act(()=>supabase.rpc('respond_delivery_offer',{p_match:match.id,p_offer:current.id,p_accept:true}))}>{s.accept}</button>}
      <button type="button" disabled={busy} className="btn-ghost min-h-11" onClick={edit}>{s.counter}</button>
      {current.proposer_id!==myUserId&&<button type="button" disabled={busy} className="min-h-11 px-3 text-muted underline" onClick={()=>act(()=>supabase.rpc('respond_delivery_offer',{p_match:match.id,p_offer:current.id,p_accept:false}))}>{s.decline}</button>}
     </div>}
    </>}
   </div>:writable&&!editing&&summary&&<button type="button" className="btn-primary mt-4 min-h-11" onClick={edit}>{s.propose}</button>}
   {paused&&<p className="mt-2 text-muted">{s.paused}</p>}
   {editing&&writable&&<form className="mt-4 space-y-3 pb-1" onSubmit={event=>{
    event.preventDefault();const arrangements=handover.trim()||e.handoverPending;if(!agreementMessage(fee,currency,arrangements,lang)){setError(s.invalid);return;}
    if(!validBookingDates(collection,delivery,today)){setError(e.invalidDates);return;}
    const key=JSON.stringify([match.id,fee,currency,handover,previous,collection,delivery]);
    if(submission.current?.key!==key)submission.current={key,id:crypto.randomUUID()};
    void act(()=>supabase.rpc('propose_delivery_offer',{p_match:match.id,p_id:submission.current!.id,p_amount:Number(fee),p_currency:currency,p_handover:arrangements,p_previous:previous,p_collection_date:collection||null,p_delivery_date:delivery||null}));
   }}>
    <div className="grid grid-cols-2 gap-3"><label>{s.fee}<input className="field mt-1 w-full" type="number" inputMode="decimal" min="0" max="1000000" step="0.01" required value={fee} disabled={busy} onChange={event=>setFee(event.target.value)}/></label><label>{s.currency}<select className="field mt-1 w-full" value={currency} disabled={busy} onChange={event=>setCurrency(event.target.value)}>{AGREEMENT_CURRENCIES.map(c=><option key={c}>{c}</option>)}</select></label></div>
    <details className="rounded-xl border border-line p-3"><summary className="cursor-pointer font-medium text-forest">{e.handoverDetails} ({e.optional})</summary>
    <fieldset className="mt-3"><legend className="text-sm font-semibold text-forest">{j.pickup}</legend><div className="mt-2 flex flex-wrap gap-2">{handoverChoices.map(choice=><button type="button" key={choice} disabled={busy} aria-pressed={handover.split('\n')[0]===choice} className={`min-h-11 rounded-xl border px-3 py-2 text-sm ${handover.split('\n')[0]===choice?'border-forest bg-success-bg text-forest':'border-line'}`} onClick={()=>setHandover(current=>chooseHandover(current,choice,handoverChoices))}>{choice}</button>)}</div><p className="mt-2 text-xs text-muted">{j.handoverHelp}</p></fieldset>
    <label className="mt-3 block" htmlFor={`handover-${match.id}`}>{s.handover}</label><textarea id={`handover-${match.id}`} className="field mt-1 w-full" rows={2} maxLength={500} value={handover} disabled={busy} onChange={event=>setHandover(event.target.value)}/>
    <div className="grid gap-3 sm:grid-cols-2"><label>{e.collection} ({e.optional})<input className="field mt-1 w-full min-w-0" type="date" min={today} value={collection} disabled={busy} onChange={event=>setCollection(event.target.value)}/></label><label>{e.delivery} ({e.optional})<input className="field mt-1 w-full min-w-0" type="date" min={collection||today} value={delivery} disabled={busy} onChange={event=>setDelivery(event.target.value)}/></label></div>
    <p className="mt-2 text-sm text-muted">{e.datesHint}</p></details>
    {!handover.trim()&&<p className="text-sm text-muted">{e.handoverPending}</p>}<p className="text-sm text-muted">{e.directShort}</p>
    <div className="flex gap-2"><button disabled={busy} className="btn-primary min-h-11">{s.send}</button><button type="button" disabled={busy} className="btn-ghost min-h-11" onClick={()=>{setEditing(false);if(!current)setViewing(false);}}>{s.cancel}</button></div>
   </form>}
   {!editing&&<p className="mt-4 text-muted">{e.reviewBenefit}</p>}
   {past.length>0&&<details className="mt-2"><summary className="min-h-11 cursor-pointer text-muted">{s.history} ({past.length})</summary><ul className="max-h-48 space-y-3 overflow-y-auto">{past.map(o=><li key={o.id} className="border-t border-line pt-2"><p className="font-medium">{money(o)} · {o.status==='declined'?s.declined:s.superseded}</p><p className="text-muted">{o.proposer_id===myUserId?s.you:s.partner} · {new Date(o.created_at).toLocaleString(locale)}</p><p className="whitespace-pre-wrap break-words">{o.handover}</p>{(o.collection_date||o.delivery_date)&&<p className="mt-1 text-muted">{e.collection}: {date(o.collection_date)} · {e.delivery}: {date(o.delivery_date)}</p>}</li>)}</ul></details>}
   {!editing&&<details className="mt-4 border-t border-line pt-3 text-xs text-muted"><summary className="cursor-pointer">{e.reference}</summary><p className="mt-2 break-all">{match.id}</p></details>}
   {error&&<p role="alert" className="mt-2 text-danger">{error} <button type="button" disabled={busy} className="min-h-11 underline" onClick={()=>refresh().then(()=>setError('')).catch(()=>setError(e.failed))}>{s.retry}</button></p>}
  </dialog>
 </section>;
}
