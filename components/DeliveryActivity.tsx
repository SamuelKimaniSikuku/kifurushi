"use client";
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Activity = Record<string, number | string | null>;
const steps = [['requests','Requests'],['accepted','Accepted'],['agreed','Fee agreed'],['collected','Collection recorded'],['received','Receipt confirmed'],['reviewed','Reviewed']] as const;
const waiting = [['awaiting_reply','Awaiting a response'],['awaiting_agreement','Fee to agree'],['awaiting_collection','Collection to confirm'],['awaiting_receipt','Receipt to confirm'],['awaiting_review','First review to leave']] as const;
export default function DeliveryActivity(){
 const [data,setData]=useState<Activity|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(false);
 const load=useCallback(async()=>{
  setLoading(true);setError(false);
  try{const result=await supabase.rpc('admin_delivery_engagement');if(result.error||!result.data||typeof result.data.requests!=='number')throw new Error('load');setData(result.data);}catch{setError(true);}finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 const count=(key:string)=>Number(data?.[key]??0);
 return <section aria-labelledby="delivery-activity-title" className="card mt-6 p-4 sm:p-6">
  <div className="flex items-center justify-between gap-3"><div><h2 id="delivery-activity-title" className="text-xl font-bold text-forest">From request to delivery</h2><p className="mt-1 text-sm text-muted">Requests started in the last 30 days</p></div><button type="button" className="btn-ghost min-h-11" disabled={loading} onClick={load}>Refresh</button></div>
  {loading&&!data&&<p role="status" className="mt-4 text-muted">Loading delivery activity…</p>}
  {error&&<p role="alert" className="mt-4 text-danger">Could not load delivery activity. Check administrator access and try Refresh.</p>}
  {data&&<>
   <ol className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{steps.map(([key,label])=><li key={key} className="rounded-xl bg-sand p-3"><p className="text-2xl font-bold text-forest">{count(key)}</p><p className="mt-1 text-sm text-muted">{label}</p><div className="mt-3 h-1 rounded-full bg-sand-deep" aria-hidden><div className="h-1 rounded-full bg-leaf" style={{width:`${count('requests')?Math.min(100,count(key)/count('requests')*100):0}%`}}/></div></li>)}</ol>
   <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-line p-4"><p className="font-semibold text-forest">WhatsApp links opened</p><p className="mt-1 text-2xl font-bold text-forest">{count('whatsapp_opened')}</p><p className="mt-1 text-sm text-muted">Bookings where a member opened WhatsApp</p></div><div className="rounded-xl border border-line p-4"><p className="font-semibold text-forest">Returns from WhatsApp</p><p className="mt-1 text-2xl font-bold text-forest">{count('whatsapp_returned')}</p><p className="mt-1 text-sm text-muted">Bookings revisited through a WhatsApp link or after leaving for WhatsApp</p></div></div>
   <p className="mt-3 text-sm text-muted">{data.tracking_since?`WhatsApp tracking started ${new Date(String(data.tracking_since)).toLocaleDateString('en-GB')}.`:'WhatsApp tracking starts with this update.'} Opening WhatsApp does not confirm a message was sent or a delivery happened.</p>
   <details className="mt-3 text-sm text-muted"><summary className="min-h-11 cursor-pointer py-3">How these numbers work</summary><p>Each booking is counted once per recorded step, even if it is later cancelled. Earlier deliveries may have missing steps, so the counts need not decrease in order. A return can come from either participant; it is not a return rate for the person who opened WhatsApp. Only booking identifiers, member identifiers, action types and first/last action times are recorded here.</p></details>
   <div className="mt-3 border-t border-line pt-5"><h3 className="font-semibold text-forest">Where people need help</h3><p className="mt-1 text-sm text-muted">All current bookings, including those started more than 30 days ago</p><dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">{waiting.map(([key,label])=><div key={key} className="flex items-center justify-between gap-3"><dt className="text-sm text-muted">{label}</dt><dd className="font-semibold text-forest">{count(key)}</dd></div>)}</dl><p className="mt-4 text-sm text-muted">{count('issues')} bookings have an open issue. Handle those through Delivery reports.</p></div>
  </>}
 </section>;
}
