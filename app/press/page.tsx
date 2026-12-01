"use client";
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Package, Plane } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { publicCopy } from '@/lib/locales/publicPages';

export default function PressPage() {
 const {lang}=useLang(),s=publicCopy[lang];
 return <div className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
  <p className="text-sm font-semibold text-leaf">{s.press}</p><h1 className="mt-3 max-w-3xl text-3xl font-bold leading-tight text-forest sm:text-5xl">{s.headline}</h1><p className="mt-5 max-w-3xl text-lg leading-relaxed text-muted">{s.intro}</p>
  <section className="mt-10 rounded-2xl bg-forest p-6 text-white sm:p-8"><h2 className="text-2xl font-bold">{s.storyTitle}</h2><p className="mt-4 max-w-3xl leading-relaxed text-white/85">{s.story}</p></section>
  <section className="mt-10"><h2 className="text-2xl font-bold text-forest">{s.facts}</h2><div className="mt-5 grid gap-4 sm:grid-cols-3">{([{Icon:Package,title:s.send,body:s.sendBody},{Icon:Plane,title:s.carry,body:s.carryBody},{Icon:CheckCircle2,title:s.follow,body:s.followBody}]).map(({Icon,title,body})=><div key={title} className="card p-5"><Icon size={25} className="text-clay" aria-hidden/><h3 className="mt-4 text-lg font-semibold text-forest">{title}</h3><p className="mt-2 text-sm leading-relaxed text-muted">{body}</p></div>)}</div><p className="mt-4 text-sm leading-relaxed text-muted">{s.payment}</p></section>
  <section className="mt-10 grid gap-8 border-t border-line pt-8 sm:grid-cols-2"><div><h2 className="text-xl font-bold text-forest">{s.assets}</h2><a href="/icon.svg" download="kifurushi-icon.svg" className="mt-3 flex min-h-11 items-center text-forest underline">{s.icon}</a><a href="/press/kifurushi-facts.txt" download className="flex min-h-11 items-center text-forest underline">{s.factsheet}</a></div><div><h2 className="text-xl font-bold text-forest">{s.contact}</h2><p className="mt-3 text-sm leading-relaxed text-muted">{s.contactHelp}</p><a href="mailto:hello@kifurushiapp.com?subject=Kifurushi%20media%20enquiry" className="mt-2 inline-flex min-h-11 items-center break-all font-semibold text-forest underline">hello@kifurushiapp.com</a></div></section>
  <div className="mt-8 flex flex-wrap items-center gap-5"><Link href="/get-started" className="btn-primary">{s.discover}<ArrowRight size={18} aria-hidden/></Link><Link href="/stories" className="inline-flex min-h-11 items-center text-sm font-semibold text-forest underline">{s.storyLink}</Link></div>
 </div>;
}
