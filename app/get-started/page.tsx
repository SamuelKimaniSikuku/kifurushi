"use client";
import Link from 'next/link';
import { shoppingCopy } from '@/lib/locales/shopping';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import GettingStarted from '@/components/GettingStarted';
import { useLang } from '@/lib/i18n';
import { helpCopy } from '@/lib/locales/help';
import { readGuide } from '@/lib/help';
function Guide(){const params=useSearchParams();const guide=readGuide(params.get('guide'));return <GettingStarted key={guide??'all'} initialGuide={guide} shareable/>;}
export default function StartPage(){const {lang}=useLang();return <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14"><h1 className="text-3xl font-bold text-forest">{helpCopy[lang].title}</h1><div className="card mt-6 p-5 sm:p-7"><Suspense fallback={null}><Guide/></Suspense></div><Link href="/post/parcel?mode=shopping" className="card mt-4 block p-5 text-forest"><span className="font-semibold">{shoppingCopy[lang].online} →</span><p className="mt-1 text-sm text-muted">{shoppingCopy[lang].intro}</p></Link></div>;}
