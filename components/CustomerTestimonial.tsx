"use client";

import { useId } from "react";
import { MessageSquareQuote } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { testimonialCopy } from "@/lib/locales/testimonials";

// Text from the customer message supplied for publication. Keep private contact
// details and the screenshot out of the public site; this is not a rated review.
export default function CustomerTestimonial() {
  const { lang } = useLang();
  const s = testimonialCopy[lang];
  const titleId = useId();

  return <section aria-labelledby={titleId} className="rounded-2xl border border-line bg-white p-6 sm:p-8">
    <div className="flex items-center gap-3 text-forest">
      <MessageSquareQuote size={24} className="shrink-0 text-leaf" aria-hidden="true" />
      <h2 id={titleId} className="text-xl font-bold sm:text-2xl">{s.title}</h2>
    </div>
    <figure className="mt-5">
      <blockquote className="max-w-3xl border-l-4 border-leaf pl-5 text-lg leading-relaxed text-forest sm:text-xl">
        <p>“{s.quote}”</p>
      </blockquote>
      <figcaption className="mt-5 pl-6">
        <p className="font-semibold text-forest">Prof</p>
        <p className="mt-1 text-sm text-muted">{s.source} · {s.note}</p>
      </figcaption>
    </figure>
  </section>;
}
