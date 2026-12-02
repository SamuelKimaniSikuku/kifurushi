'use client';
import { useCallback, useEffect, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLang } from '@/lib/i18n';
import { shoppingCopy } from '@/lib/locales/shopping';
import { safeProductUrl, shoppingStage, type ShoppingOrder } from '@/lib/shopping';
import type { MatchDetail } from '@/lib/db';
import EvidencePhotos from './EvidencePhotos';

export default function ShoppingBooking({match,held,onChanged}:{match:MatchDetail;held:boolean;onChanged:()=>void}) {
 const {lang}=useLang(),s=shoppingCopy[lang];
 const [order,setOrder]=useState<ShoppingOrder|null>(null),[loaded,setLoaded]=useState(false),[loadError,setLoadError]=useState(false);
 const [editing,setEditing]=useState<'address'|'ordered'|'received'|null>(null);
 const [address,setAddress]=useState(''),[expected,setExpected]=useState(''),[tracking,setTracking]=useState(''),[weight,setWeight]=useState(''),[photos,setPhotos]=useState<string[]>([]),[checked,setChecked]=useState(false);
 const [busy,setBusy]=useState(false),[uploading,setUploading]=useState(false),[error,setError]=useState('');
 const pending=match.status==='requested',traveller=match.role==='traveler';
 const visible=!['cancelled','declined'].includes(match.status);
 const load=useCallback(async()=>{
  if(pending||!visible){setLoaded(true);return;}
  try {const {data,error}=await supabase.from('shopping_orders').select('*').eq('match_id',match.id).maybeSingle();if(error)throw error;setOrder(data as ShoppingOrder|null);setLoadError(!data);}catch{setLoadError(true);}finally{setLoaded(true);}
 },[match.id,pending,visible]);
 useEffect(()=>{void load();const timer=setInterval(()=>{if(document.visibilityState==='visible')void load();},30000);return()=>clearInterval(timer);},[load]);
 if(!visible)return null;
 const today=new Date().toISOString().slice(0,10),late=!!order&&order.receive_by<today;
 const writable=match.travelerVerified===true&&!held&&['accepted','escrow_paid'].includes(match.status);
 const date=(v:string)=>new Date(v+'T12:00:00').toLocaleDateString(lang,{day:'numeric',month:'short',year:'numeric'});
 function start(action:typeof editing){setEditing(action);setAddress(order?.receiving_address??'');setExpected(order?.expected_date??'');setTracking(order?.tracking_reference??'');setError('');}
 async function submit(e:React.FormEvent){
  e.preventDefault();if(!editing||busy||uploading||!order)return;
  if(editing==='ordered'&&!order.ordered_at&&(!expected||expected<today||expected>order.receive_by)){setError(s.errorDate);return;}
  if(editing==='received'&&(!checked||!photos.length||!Number.isFinite(Number(weight))||Number(weight)<=0||Number(weight)>1000)){setError(s.errorReceipt);return;}
  setBusy(true);setError('');
  const details=editing==='address'?{address}:editing==='ordered'?{expectedDate:expected,tracking}:{weightKg:Number(weight),photoPaths:photos,contentsChecked:checked};
  try {const {data,error}=await supabase.rpc('update_shopping_order',{p_match:match.id,p_action:editing,p_details:details});if(error)throw error;setOrder(data as ShoppingOrder);setEditing(null);onChanged();}
  catch(e){setError(e&&typeof e==='object'&&'message' in e?String(e.message):s.failed);}finally{setBusy(false);}
 }
 return <section aria-label={s.title} className="rounded-xl border border-line p-4 text-sm">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold text-forest"><ShoppingBag size={18}/>{s.title}</h3><span className="text-xs text-muted">{s.private}</span></div>
  {match.productUrl&&safeProductUrl(match.productUrl)&&<a href={match.productUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center font-semibold text-forest underline">{s.product} ↗</a>}
  {pending?<p className="mt-2 text-muted">{s.pending} {s.wait}</p>:<>
   {!loaded&&<p role="status" className="mt-3">…</p>}
   {loadError&&<p role="alert" className="mt-3 text-danger">{s.loadFailed} <button type="button" className="min-h-11 underline" onClick={()=>void load()}>{s.retry}</button></p>}
   {order&&<>
    <p role="status" className="mt-3 font-semibold text-forest">{s[shoppingStage(order,match.status)]}</p>
    <p className="mt-1 text-muted">{s.deadline}: {date(order.receive_by)}</p>
    {order.receiving_address?<details className="mt-3 rounded-lg bg-sand p-3" open={!order.ordered_at}><summary className="cursor-pointer font-semibold">{s.address}</summary><p className="mt-2 whitespace-pre-wrap break-words">{order.receiving_address}</p></details>:!traveller&&<p className="mt-3">{s.waitingAddress}</p>}
    {order.expected_date&&<p className="mt-3">{s.expected}: {date(order.expected_date)}</p>}
    {order.tracking_reference&&<p className="mt-2 break-words">{s.tracking}: {order.tracking_reference}</p>}
    {order.received_at&&<div className="mt-3 space-y-3"><p>{s.weight}: {Number(order.received_weight_kg)}</p><EvidencePhotos paths={order.photo_paths}/><p className="text-muted">{s.receivedNote}</p>{Number(order.received_weight_kg)!==match.parcelWeightKg&&<p className="text-muted">{s.weightNote}</p>}</div>}
    {late&&!order.ordered_at&&<p role="status" className="mt-3 rounded-lg bg-warn-bg p-3 text-warn">{s.late}</p>}
    {!editing&&writable&&<div className="mt-3 flex flex-wrap gap-2">
     {traveller&&!order.ordered_at&&!late&&<button type="button" className="btn-primary min-h-11" onClick={()=>start('address')}>{s.shareAddress}</button>}
     {!traveller&&order.receiving_address&&!order.received_at&&(!late||order.ordered_at)&&<button type="button" className="btn-primary min-h-11" onClick={()=>start('ordered')}>{order.ordered_at?s.saveTracking:s.ordered}</button>}
     {traveller&&order.ordered_at&&!order.received_at&&<button type="button" className="btn-primary min-h-11" onClick={()=>start('received')}>{s.receive}</button>}
    </div>}
    {editing&&writable&&<form onSubmit={submit} className="mt-4 space-y-3">
     {editing==='address'&&<label className="block font-medium">{s.address}<textarea className="field mt-1" required minLength={10} maxLength={1000} rows={4} value={address} disabled={busy} onChange={e=>setAddress(e.target.value)}/><span className="mt-2 block text-xs font-normal text-muted">{s.addressHint}</span></label>}
     {editing==='ordered'&&<><label className="block font-medium">{s.expected}<input className="field mt-1" type="date" required min={order.ordered_at?undefined:today} max={order.receive_by} value={expected} disabled={busy||!!order.ordered_at} onChange={e=>setExpected(e.target.value)}/></label><label className="block font-medium">{s.tracking}<input className="field mt-1" value={tracking} maxLength={300} disabled={busy} onChange={e=>setTracking(e.target.value)}/></label><p className="text-xs text-muted">{s.trackingHint}</p></>}
     {editing==='received'&&<><label className="block font-medium">{s.weight}<input className="field mt-1" type="number" inputMode="decimal" step="any" min="0.001" max="1000" required value={weight} disabled={busy} onChange={e=>setWeight(e.target.value)}/></label><p className="font-medium">{s.photos}</p><EvidencePhotos paths={photos} onChange={setPhotos} onBusy={setUploading} disabled={busy}/><label className="flex items-start gap-2"><input type="checkbox" required className="mt-1" checked={checked} disabled={busy} onChange={e=>setChecked(e.target.checked)}/>{s.checked}</label></>}
     {error&&<p role="alert" className="field-error">{error}</p>}
     <div className="flex flex-wrap gap-2"><button className="btn-primary min-h-11" type="submit" disabled={busy||uploading}>{busy?s.saving:editing==='address'?s.shareAddress:editing==='received'?s.receive:order.ordered_at?s.saveTracking:s.ordered}</button><button type="button" className="btn-ghost min-h-11" disabled={busy||uploading} onClick={()=>setEditing(null)}>{s.cancel}</button></div>
    </form>}
   </>}
  </>}
  <p className="mt-4 text-xs text-muted">{s.payment}</p><p className="mt-2 text-xs text-muted">{s.report}</p>
 </section>;
}
