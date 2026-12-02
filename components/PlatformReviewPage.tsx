"use client";
import Link from 'next/link';
import { useLang } from '@/lib/i18n';
import { platformReviewCopy } from '@/lib/locales/platformReviews';
import PlatformReviewForm from './PlatformReviewForm';
import CustomerTestimonial from './CustomerTestimonial';
export default function PlatformReviewPage({testimonial=false}:{testimonial?:boolean}){
 const {lang}=useLang(),s=platformReviewCopy[lang];
 return <main className="mx-auto max-w-xl px-4 py-10 sm:py-14">
  <p className="mb-3 text-sm font-semibold text-muted">{s.link}</p>
  <h1 className="font-display text-3xl font-bold text-forest sm:text-4xl">{s.title}</h1>
  <p className="mt-3 text-lg text-muted">{s.intro}</p>
  <PlatformReviewForm/>
  <p className="mt-5 text-sm text-muted">{s.about}</p>
  <Link href="/dashboard#ratings" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-forest underline">{s.memberReviews}</Link>
  {testimonial&&<div className="mt-8"><CustomerTestimonial/></div>}
 </main>;
}
