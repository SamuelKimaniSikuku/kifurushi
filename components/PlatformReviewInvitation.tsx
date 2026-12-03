"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLang } from '@/lib/i18n';
import { platformReviewCopy } from '@/lib/locales/platformReviews';
export default function PlatformReviewInvitation({userId,compact=false}:{userId:string;compact?:boolean}){
 const {lang}=useLang(),s=platformReviewCopy[lang];
 const [state,setState]=useState<'loading'|'new'|'saved'|'error'>('loading');
 useEffect(()=>{
  let alive=true;
  const load=()=>supabase.from('platform_reviews').select('user_id').eq('user_id',userId).maybeSingle().then(({data,error})=>{if(alive)setState(error?'error':data?'saved':'new');});
  void load();window.addEventListener('focus',load);
  return()=>{alive=false;window.removeEventListener('focus',load);};
 },[userId]);
 if(state==='loading'||state==='error')return null;
 if(compact)return <aside className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line py-3 text-sm">
  <p className="flex items-center gap-2 text-muted"><Star size={17} className="shrink-0 text-gold-deep" aria-hidden/>{state==='saved'?s.submitted:s.invite}</p>
  <Link href="/review" className="inline-flex min-h-11 items-center rounded-lg font-semibold text-forest underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf">{state==='saved'?s.edit:s.link}</Link>
 </aside>;
 return <aside className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
  <div className="flex items-center gap-3"><Star size={21} className="shrink-0 text-gold-deep" aria-hidden/><div><p className="font-semibold text-forest">{state==='saved'?s.submitted:s.invite}</p>{state==='new'&&<p className="mt-1 text-sm text-muted">{s.inviteHint}</p>}</div></div>
  <Link href="/review" className="btn-ghost">{state==='saved'?s.edit:s.link}</Link>
 </aside>;
}
