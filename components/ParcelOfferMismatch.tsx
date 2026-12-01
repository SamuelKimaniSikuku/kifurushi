"use client";
import { shoppingCopy } from '@/lib/locales/shopping';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useLang } from '@/lib/i18n';
import { categoryNames } from '@/lib/locales/parcelContents';
import { label } from '@/lib/countries';
import { offerRecoveryCopy } from '@/lib/locales/offerRecovery';
import type { MyListing } from '@/lib/db';
import type { ParcelRequest } from '@/lib/types';

export default function ParcelOfferMismatch({parcel,trips,onClose}:{parcel:ParcelRequest;trips:MyListing[];onClose:()=>void}) {
 const {lang}=useLang(),s=offerRecoveryCopy[lang],names=categoryNames[lang];
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{dialog.current?.showModal();},[]);
 const returnTo=`/parcels?open=${encodeURIComponent(parcel.id)}`;
 return <dialog ref={dialog} onCancel={onClose} onClose={onClose} aria-labelledby="offer-items-title" className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-line bg-white p-5 text-ink shadow-xl backdrop:bg-black/40">
  <div className="flex items-start justify-between gap-3"><h2 id="offer-items-title" className="text-lg font-semibold text-forest">{s.title}</h2><button type="button" className="btn-ghost min-h-11" onClick={onClose}>{s.close}</button></div>
  <p className="mt-4 break-words font-semibold">{parcel.description}</p>
  <p className="mt-1 text-sm text-muted">{s.listedAs}: {parcel.categories.map(c=>names[c]).join(', ')}</p>
  <p className="mt-3 text-sm">{parcel.purchaseMode==='online_purchase'?shoppingCopy[lang].mismatch:s.reason}</p><p className="mt-2 text-sm text-muted">{s.help}</p>
  <ul className="mt-4 space-y-3">{trips.map(trip=><li key={trip.id} className="rounded-xl bg-sand p-3">
   <p className="font-medium text-forest">{label(trip.fromCountry)} → {label(trip.toCountry)} · {new Date(trip.date+'T12:00:00').toLocaleDateString(lang,{day:'numeric',month:'short',year:'numeric'})}</p>
   <p className="mt-1 text-sm text-muted">{s.accepts}: {trip.categories.map(c=>names[c]).join(', ')}</p>
   <Link href={`/post/trip?edit=${encodeURIComponent(trip.id)}&next=${encodeURIComponent(returnTo)}#${parcel.purchaseMode==='online_purchase'?'shopping':'cats'}`} className="btn-primary mt-3 min-h-11">{s.edit}</Link>
  </li>)}</ul>
  <p className="mt-4 text-xs text-muted">{s.wrongCategory}</p>
 </dialog>;
}
