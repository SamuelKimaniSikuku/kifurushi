"use client";
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { CircleHelp, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { helpCopy } from '@/lib/locales/help';
import GettingStarted from './GettingStarted';

/** Help stays on the page; a WhatsApp handoff remains available inside. */
export default function WhatsAppButton({inline=false}:{inline?:boolean}) {
 const {lang}=useLang(),s=helpCopy[lang],pathname=usePathname();
 const [open,setOpen]=useState(false),dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(open)dialog.current?.showModal();else dialog.current?.close();},[open]);
 useEffect(()=>{setOpen(false);},[pathname]);
 if(!inline && ['/post/parcel','/get-started'].includes(pathname))return null;
 const guide=pathname==='/post/parcel'?'parcel':pathname==='/post/trip'?'trip':pathname.startsWith('/auth')?'account':null;
 return <>
  <button type="button" onClick={()=>setOpen(true)} aria-haspopup="dialog" className={inline?'inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-forest underline':`fixed bottom-5 right-4 z-40 inline-flex min-h-12 items-center gap-2 rounded-full bg-forest ${pathname==='/dashboard'?'px-3.5 sm:px-4':'px-4'} py-3 text-sm font-semibold text-white shadow-lg ring-2 ring-white`}><CircleHelp size={20} aria-hidden/><span className={!inline&&pathname==='/dashboard'?'sr-only sm:not-sr-only':undefined}>{s.title}</span></button>
  <dialog ref={dialog} onCancel={()=>setOpen(false)} onClose={()=>setOpen(false)} aria-label={s.title} className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-line bg-white p-5 text-ink shadow-xl backdrop:bg-black/40">
   <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-xl font-bold text-forest">{s.title}</h2><button type="button" aria-label={s.close} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-sand" onClick={()=>setOpen(false)}><X size={21} aria-hidden/></button></div>
   {open && <GettingStarted initialGuide={guide} currentTask={guide} onNavigate={()=>setOpen(false)}/>}
  </dialog>
 </>;
}
