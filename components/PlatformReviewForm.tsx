"use client";
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Star } from 'lucide-react';
import { useSession, type Session } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { useLang } from '@/lib/i18n';
import { platformReviewCopy } from '@/lib/locales/platformReviews';
import { platformReviewSchema, type PlatformReview } from '@/lib/platformReviews';

function MemberForm({ session }: {session: Session}) {
 const {lang}=useLang(),s=platformReviewCopy[lang];
 const [saved,setSaved]=useState<PlatformReview|null>(null),[editing,setEditing]=useState(false);
 const [rating,setRating]=useState(0),[comment,setComment]=useState(''),[consent,setConsent]=useState(false);
 const [loading,setLoading]=useState(true),[loadError,setLoadError]=useState(false),[attempt,setAttempt]=useState(0);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false),alive=useRef(true),status=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
  let active=true;setLoading(true);setLoadError(false);
  supabase.from('platform_reviews').select('*').eq('user_id',session.userId).maybeSingle().then(({data,error})=>{
   if(!active)return;
   if(error)setLoadError(true);else if(data){setSaved(data);setRating(data.rating);setComment(data.comment);setConsent(data.feature_consent);}
   setLoading(false);
  });
  return()=>{active=false;};
 },[session.userId,attempt]);
 async function submit(event:React.FormEvent){
  event.preventDefault();if(lock.current)return;
  const parsed=platformReviewSchema.safeParse({rating,comment,featureConsent:consent});
  if(!parsed.success){setError(rating===0?s.choose:s.invalid);return;}
  lock.current=true;setBusy(true);setError('');
  try{
   const fields={rating:parsed.data.rating,comment:parsed.data.comment,feature_consent:parsed.data.featureConsent};
   const query=saved ? supabase.from('platform_reviews').update(fields).eq('user_id',session.userId) : supabase.from('platform_reviews').insert(fields);
   const {data,error}=await query.select().single();
   if(error)throw error;
   if(!alive.current)return;
   setSaved(data);setEditing(false);
   requestAnimationFrame(()=>status.current?.focus());
  }catch{if(alive.current)setError(s.error);}finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 if(loading)return <p role="status" className="p-6 text-muted">{s.loading}</p>;
 if(loadError)return <div className="p-6"><p role="alert">{s.loadError}</p><button className="btn-ghost mt-3" onClick={()=>setAttempt(n=>n+1)}>{s.retry}</button></div>;
 if(saved&&!editing)return <div className="p-6 sm:p-8">
  <CheckCircle2 className="mb-3 text-success" size={32} aria-hidden />
  <h2 ref={status} tabIndex={-1} className="text-2xl font-bold text-forest outline-none">{s.submitted}</h2>
  <p className="mt-2 text-muted">{s.thanks}</p>
  <p className="mt-5 flex gap-1" aria-label={s.stars(saved.rating)}>{[1,2,3,4,5].map(n=><Star key={n} size={25} aria-hidden className={n<=saved.rating?'fill-gold text-gold-deep':'text-line'}/>)}</p>
  {saved.comment&&<p className="mt-3 whitespace-pre-wrap break-words">{saved.comment}</p>}
  <button className="mt-5 min-h-11 font-semibold text-forest underline" onClick={()=>setEditing(true)}>{s.edit}</button>
 </div>;
 return <form onSubmit={submit} className="space-y-5 p-6 sm:p-8">
  <p className="text-sm text-muted">{s.account} <span className="font-semibold text-forest">{session.name}</span></p>
  <fieldset disabled={busy}>
   <legend className="font-semibold">{s.rating}</legend>
   <div className="mt-3 flex gap-2">{[1,2,3,4,5].map(n=><label key={n} className="cursor-pointer">
    <input className="peer sr-only" type="radio" name="platform-rating" value={n} checked={rating===n} onChange={()=>{setRating(n);setError('');}} aria-label={`${s.stars(n)} — ${s.labels[n-1]}`}/>
    <span className="flex h-11 w-11 items-center justify-center rounded-xl peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-forest"><Star size={33} aria-hidden className={n<=rating?'fill-gold text-gold-deep':'text-line'}/></span>
   </label>)}</div>
   <p className="mt-1 min-h-5 text-sm text-muted" aria-live="polite">{rating?s.labels[rating-1]:s.choose}</p>
  </fieldset>
  <div><label className="field-label" htmlFor="platform-comment">{s.comment}</label><textarea id="platform-comment" className="field mt-2" rows={3} maxLength={300} value={comment} disabled={busy} onChange={e=>setComment(e.target.value)} placeholder={s.placeholder}/><p className="mt-1 text-right text-xs text-muted">{comment.length}/300</p></div>
  <label className="flex items-start gap-3 text-sm leading-relaxed"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-forest" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>{s.consent}</label>
  {error&&<p role="alert" className="field-error">{error}</p>}
  <button type="submit" disabled={busy} className="btn-primary w-full">{busy?s.saving:saved?s.update:s.submit}</button>
  <p className="text-xs leading-relaxed text-muted">{s.privacy}</p>
 </form>;
}

export default function PlatformReviewForm(){
 const {session,loading}=useSession();const {lang}=useLang(),s=platformReviewCopy[lang];
 return <div className="card mt-6">{loading?<p role="status" className="p-6 text-muted">{s.loading}</p>:session?<MemberForm key={session.userId} session={session}/>:<div className="p-6 sm:p-8"><p className="mb-5 text-muted">{s.signInHint}</p><Link className="btn-primary w-full text-center" href="/auth?mode=signin&next=%2Freview">{s.signIn}</Link></div>}</div>;
}
