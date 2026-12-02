"use client";
import { useLang } from "@/lib/i18n";
import { listingRequestCopy } from "@/lib/locales/listingRequests";

export default function RequestStatusError({ retry }: { retry: () => Promise<unknown> }) {
  const { lang } = useLang();
  const copy = listingRequestCopy[lang];
  return <div role="alert" className="mt-4 rounded-xl border border-line bg-white p-4 text-sm">
    <p>{copy.error}</p>
    <button type="button" className="mt-2 min-h-11 font-semibold text-forest underline" onClick={() => { void retry().catch(() => {}); }}>{copy.retry}</button>
  </div>;
}
