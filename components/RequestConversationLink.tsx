"use client";

import Link from "next/link";
import { useLang } from "@/lib/i18n";
import type { ListingRequest } from "@/lib/listingRequests";
import { listingRequestCopy } from "@/lib/locales/listingRequests";
import { conversationHref } from "@/lib/matching";

export default function RequestConversationLink({ request, viewerId, className = "flex-1" }: {
  request: ListingRequest; viewerId?: string; className?: string;
}) {
  const { lang } = useLang();
  const copy = listingRequestCopy[lang];
  return <Link href={conversationHref(request.id)}
    className={`inline-flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-xl bg-success-bg px-3 py-2.5 text-center text-sm font-semibold text-forest hover:bg-sage focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf focus-visible:ring-offset-2 ${className}`}>
    <span>{request.status === "requested" && request.requesterId === viewerId ? copy.sent : copy.statuses[request.status]}</span>
    <span className="text-xs underline underline-offset-2">{copy.view} →</span>
  </Link>;
}
