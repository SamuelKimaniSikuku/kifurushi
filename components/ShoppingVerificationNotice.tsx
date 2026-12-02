"use client";
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { shoppingCopy } from '@/lib/locales/shopping';

export default function ShoppingVerificationNotice({traveller=true}:{traveller?:boolean}) {
 const {lang}=useLang(),s=shoppingCopy[lang];
 return <div className="rounded-xl bg-sand p-4 text-sm" role="status">
  <p className="flex items-center gap-2 font-semibold text-forest"><ShieldCheck size={18} aria-hidden />{s.verificationTitle}</p>
  <p className="mt-2 text-muted">{traveller?s.verificationRequired:s.verificationBuyer}</p>
  <p className="mt-3 leading-relaxed text-muted">{s.verificationWhy}</p>
  {traveller&&<Link href="/verify" className="btn-primary mt-3 min-h-11">{s.verificationAction}</Link>}
 </div>;
}

export function ShoppingVerificationExplanation() {
 const {lang}=useLang(),s=shoppingCopy[lang];
 return <details className="mt-3 text-sm">
  <summary className="cursor-pointer font-semibold text-forest underline underline-offset-4">{s.verificationWhyTitle}</summary>
  <p className="mt-2 max-w-prose leading-relaxed text-muted">{s.verificationWhy}</p>
 </details>;
}

export function ShoppingVerificationDialog({onClose}:{onClose:()=>void}) {
 const {lang}=useLang(),s=shoppingCopy[lang];
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{dialog.current?.showModal();},[]);
 return <dialog ref={dialog} onCancel={onClose} onClose={onClose} aria-label={s.verificationTitle} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-white p-5 text-ink shadow-xl backdrop:bg-black/40">
  <ShoppingVerificationNotice />
  <button type="button" className="btn-ghost mt-3 min-h-11" onClick={onClose}>{s.cancel}</button>
 </dialog>;
}
