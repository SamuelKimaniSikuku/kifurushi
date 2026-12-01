"use client";
import { useState } from 'react';
import Link from 'next/link';
import { Package, Plane, UserPlus } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { helpCopy } from '@/lib/locales/help';
import { guideActions, guideHref, guideIds, supportHref, type GuideId } from '@/lib/help';

export default function GettingStarted({initialGuide=null, onNavigate, shareable=false, currentTask}: {initialGuide?:GuideId|null;onNavigate?:()=>void;shareable?:boolean;currentTask?:GuideId|null}) {
 const {lang}=useLang(), s=helpCopy[lang];
 const [guide,setGuide]=useState<GuideId|null>(initialGuide), [notice,setNotice]=useState('');
 const icons={account:UserPlus,parcel:Package,trip:Plane};
 const steps=guide ? s[`${guide}Steps`] : [];
 return <div>
  <p className="text-base text-muted">{s.intro}</p>
  <div role="group" aria-label={s.title} className="mt-5 grid gap-2 sm:grid-cols-3">
   {guideIds.map(id=>{const Icon=icons[id];return <button key={id} type="button" aria-pressed={guide===id} className={`flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left text-sm font-semibold ${guide===id?'border-forest bg-success-bg text-forest':'border-line bg-white hover:bg-sand'}`} onClick={()=>{setGuide(id);setNotice('');if(shareable)window.history.replaceState(window.history.state,'',guideHref(id));}}><Icon className="shrink-0" size={21} aria-hidden/>{s[id]}</button>;})}
  </div>
  {guide && <section aria-label={s[guide]} className="mt-5 rounded-2xl bg-sand p-4 sm:p-5">
   <ol className="space-y-5">{steps.map(([title,body],index)=><li key={title} className="flex gap-3"><span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-forest text-sm font-semibold text-white">{index+1}</span><div><h2 className="font-body text-base font-semibold text-forest">{title}</h2><p className="mt-1 text-sm leading-relaxed text-muted">{body}</p></div></li>)}</ol>
   <>{guide===currentTask ? <button type="button" className="btn-primary mt-5 w-full" onClick={onNavigate}>{s.backToForm}</button> : <Link href={guideActions[guide]} onClick={onNavigate} className="btn-primary mt-5 w-full">{s[`${guide}Cta`]}</Link>}</>
   {guide==='account' && guide!==currentTask && <Link href="/auth?mode=signin" onClick={onNavigate} className="mt-2 flex min-h-11 items-center justify-center text-sm font-semibold text-forest underline">{s.signin}</Link>}
  </section>}
  <p className="mt-4 text-sm text-muted">{s.noDownload}</p>
  <details className="mt-4 border-t border-line pt-3"><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-forest">{s.existing}</summary><p className="text-sm text-muted">{s.existingBody}</p><Link href="/dashboard#deliveries" onClick={onNavigate} className="inline-flex min-h-11 items-center text-sm font-semibold text-forest underline">{s.dashboard}</Link></details>
  <div className="mt-2 flex flex-wrap gap-x-5 text-sm"><Link href="/faq" onClick={onNavigate} className="inline-flex min-h-11 items-center text-forest underline">{s.questions}</Link><a href={supportHref(lang)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-forest underline">{s.human}</a></div>
  {shareable && <><button type="button" className="mt-3 min-h-11 text-sm font-semibold text-forest underline" onClick={()=>navigator.clipboard.writeText(`https://www.kifurushiapp.com${guideHref(guide)}`).then(()=>setNotice(s.copied)).catch(()=>setNotice(s.copyFailed))}>{s.share}</button>{notice&&<p role="status" className="text-sm text-muted">{notice}</p>}</>}
 </div>;
}
