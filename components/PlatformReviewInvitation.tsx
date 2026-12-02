"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLang } from '@/lib/i18n';
import { platformReviewCopy } from '@/lib/locales/platformReviews';
export default function PlatformReviewInvitation({userId}:{userId:string}){
 const {lang}=useLang(),s=platformReviewCopy[lang];
 const [state,setState]=useState<'loading'|'new'|'saved'|'error'>('loading');
 useEffect(()=>{
  let alive=true;
  const load=()=>supabase.from('platform_reviews').select('user_id').eq('user_id',userId).maybeSingle().then(({data,error})=>{if(alive)setState(error?'error':data?'saved':'new');});
  void load();window.addEventListener('focus',load);
  return()=>{alive=false;window.removeEventListener('focus',load);};
 },[userId]);
 if(state==='loading'||state==='error')return null;
 return <aside className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
  <div className="flex items-center gap-3"><Star size={21} className="shrink-0 text-gold-deep" aria-hidden/><div><p className="font-semibold text-forest">{state==='saved'?s.submitted:s.invite}</p>{state==='new'&&<p className="mt-1 text-sm text-muted">{s.inviteHint}</p>}</div></div>
  <Link href="/review" className="btn-ghost">{state==='saved'?s.edit:s.link}</Link>
 </aside>;
}
