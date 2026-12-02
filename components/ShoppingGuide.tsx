'use client';

import Link from 'next/link';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { shoppingGuideCopy } from '@/lib/locales/shoppingGuide';
import { ShoppingVerificationExplanation } from './ShoppingVerificationNotice';

export function ShoppingSteps({ columns = false }: { columns?: boolean }) {
  const { lang } = useLang();
  const s = shoppingGuideCopy[lang];
  return (
    <ol className={`grid gap-5 ${columns ? 'md:grid-cols-3' : ''}`}>
      {s.steps.map((step, index) => (
        <li key={step.title} className="flex items-start gap-3">
          <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest text-xs font-semibold text-white">{index + 1}</span>
          <div>
            <p className="font-semibold text-forest">{step.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function ShoppingGuide({ columns = false }: { columns?: boolean }) {
  const { lang } = useLang();
  const s = shoppingGuideCopy[lang];
  return (
    <section id="shop-online" aria-labelledby="shopping-guide-title" className="card scroll-mt-24 p-5 sm:p-8">
      <div className="flex items-center gap-2 text-leaf">
        <ShoppingBag size={21} aria-hidden />
        <span className="rounded-full bg-success-bg px-3 py-1 text-xs font-semibold">{s.newBadge}</span>
      </div>
      <h2 id="shopping-guide-title" className="mt-3 text-2xl font-bold leading-tight text-forest sm:text-3xl">{s.headline}</h2>
      <p className="mt-2 text-muted">{s.intro}</p>
      <div className="mt-6"><ShoppingSteps columns={columns} /></div>
      <ShoppingVerificationExplanation />
      <div className="mt-6 flex flex-col gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm leading-relaxed text-muted"><p>{s.handover}</p><p className="mt-1">{s.payment}</p></div>
        <Link href="/post/parcel?mode=shopping" className="btn-accent shrink-0">{s.cta}<ArrowRight size={17} aria-hidden /></Link>
      </div>
    </section>
  );
}
