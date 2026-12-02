"use client";

import { shoppingCopy } from '@/lib/locales/shopping';
import Link from "next/link";
import { ArrowRight, BellRing, Calendar, Check, Pencil, Scale, Star } from "lucide-react";
import { ParcelRequest } from "@/lib/types";
import { label } from "@/lib/countries";
import { personHref } from "@/lib/people";
import { useLang, useT } from "@/lib/i18n";
import { requestWeightCopy } from "@/lib/locales/requestWeight";
import { reviewCopy } from "@/lib/locales/reviews";
import { categoryNames, parcelContentsCopy } from "@/lib/locales/parcelContents";
import { displayWeight } from "@/lib/parcelContents";
import ShareListing from "@/components/ShareListing";
import VerifiedBadge from "@/components/ui/VerifiedBadge";
import type { ListingRequest } from "@/lib/listingRequests";
import { listingRequestCopy } from "@/lib/locales/listingRequests";
import { conversationHref } from "@/lib/matching";

export default function ParcelCard({
  parcel,
  onOffer,
  requested,
  mine,
  pending = 0,
  working = false,
  request,
  viewerId,
  checkingRequest = false,
}: {
  parcel: ParcelRequest;
  onOffer?: (parcel: ParcelRequest) => void;
  requested?: boolean;
  mine?: boolean;
  pending?: number;
  working?: boolean;
  request?: ListingRequest;
  viewerId?: string;
  checkingRequest?: boolean;
}) {
  const t = useT();
  const { lang } = useLang();
  const pc = parcelContentsCopy[lang];
  const rc = listingRequestCopy[lang];
  const date = new Date(`${parcel.neededBy}T12:00:00`).toLocaleDateString(lang, {
    day: "numeric",
    month: "short",
  });
  const shareAction = (
    <ShareListing
      url={`https://www.kifurushiapp.com/parcels?open=${parcel.id}`}
      text={t.browse.shareText(parcel.fromCity, parcel.toCity)}
    />
  );

  return (
    <article className="card card-lift group flex h-full min-w-0 flex-col gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words font-display text-lg font-bold leading-snug text-forest">{parcel.description}</h2>

        <div className="shrink-0 text-right">
          <div className="font-display text-2xl font-extrabold leading-none text-forest">
            ${parcel.budgetUsd}
          </div>
          <p className="mt-1 text-sm text-muted">{t.experience.totalBudget}</p>
        </div>
      </div>

      <div>
        <div className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 break-words font-semibold text-ink">{parcel.fromCity}</span>
          <span className="flex w-12 shrink-0 items-center gap-1.5" aria-hidden>
            <span className="flex-1 border-t border-dashed border-line-strong" />
            <ArrowRight size={16} strokeWidth={2} className="shrink-0 text-clay" />
            <span className="flex-1 border-t border-dashed border-line-strong" />
          </span>
          <span className="min-w-0 flex-1 break-words text-right font-semibold text-ink">{parcel.toCity}</span>
        </div>
        <div className="mt-1 text-xs text-muted">
          {label(parcel.fromCountry)} → {label(parcel.toCountry)}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <span className="flex items-center gap-1.5">
          <Scale size={14} strokeWidth={2} className="shrink-0" aria-hidden />
          {parcel.weightKg == null ? requestWeightCopy[lang].toAgree : displayWeight(parcel.weightKg)}
        </span>
        <span className="flex items-center gap-1.5">
          <Calendar size={14} strokeWidth={2} className="shrink-0" aria-hidden />
          {t.experience.neededBy} {date}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <span className="chip bg-success-bg text-forest">
          {parcel.purchaseMode === 'online_purchase' ? shoppingCopy[lang].purchase : shoppingCopy[lang].parcelBadge}
        </span>
        {parcel.itemCount != null && <span className="chip">{pc.items(parcel.itemCount)}</span>}
        {parcel.packageType && <span className="chip">{pc[parcel.packageType]}</span>}
        {parcel.weightKind && parcel.weightKg != null && <span className="chip">{pc[parcel.weightKind]}</span>}
        {parcel.categories.slice(0, 3).map((cat) => (
          <span key={cat} className="chip">
            {categoryNames[lang][cat]}
          </span>
        ))}
        {parcel.categories.length > 3 && (
          <span className="chip">+{parcel.categories.length - 3}</span>
        )}
      </div>
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Link
              href={personHref(parcel.senderName)}
              className="truncate rounded text-sm font-medium text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf focus-visible:ring-offset-2"
            >
              {parcel.senderName}
            </Link>
            {parcel.senderVerified ? (
              <VerifiedBadge small />
            ) : (
              <span className="inline-flex items-center rounded-full border border-line px-2 py-0.5 text-[11px] font-medium text-faint">
                {t.experience.unverified}
              </span>
            )}
            {parcel.senderRating !== null && <Link href={`${personHref(parcel.senderName)}#reviews`} className="flex basis-full items-center gap-1 text-xs text-muted hover:underline">
              <Star size={13} className="fill-gold text-gold-deep" aria-hidden />
              {reviewCopy[lang].ratingLabel(parcel.senderRating.toFixed(1))}
            </Link>}
          </div>
        </div>


      {mine ? (
        <div className="mt-auto space-y-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-line-strong px-2.5 py-1 text-[11px] font-semibold text-muted">
              {t.browse.yourParcel}
            </span>
            <Link
              href={`/post/parcel?edit=${parcel.id}`}
              className="inline-flex items-center gap-1 rounded-full border border-line-strong px-2.5 py-1 text-[11px] font-semibold text-forest transition hover:border-forest"
            >
              <Pencil size={11} strokeWidth={2.5} aria-hidden />
              {t.browse.edit}
            </Link>
            <div className="ml-auto flex">{shareAction}</div>
          </div>
          {pending > 0 && (
            <Link
              href="/dashboard"
              className="flex items-center justify-center gap-2 rounded-xl bg-clay px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-clay-deep"
            >
              <BellRing size={16} strokeWidth={2} aria-hidden />
              {t.browse.pending(pending)}
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-auto flex items-stretch justify-end gap-2 pt-1">
          {request ? <Link href={conversationHref(request.id)}
            className="inline-flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl bg-success-bg px-3 py-2.5 text-center text-sm font-semibold text-forest hover:bg-sage focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf focus-visible:ring-offset-2">
            <span>{request.status === "requested" && request.requesterId === viewerId ? rc.sent : rc.statuses[request.status]}</span>
            <span className="text-xs underline underline-offset-2">{rc.view} →</span>
          </Link> : onOffer && (requested ? (
            <button
              type="button"
              disabled
              className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-success-bg px-3 py-2.5 text-sm font-semibold text-success"
            >
              <Check size={16} strokeWidth={2} className="shrink-0" aria-hidden />
              {t.browse.offerSent}
            </button>
          ) : (
            <button className="btn-primary min-w-0 flex-1 px-3" disabled={working || checkingRequest} onClick={() => onOffer(parcel)}>
              {checkingRequest ? rc.checking : t.browse.offerToCarry}
            </button>
          ))}
          {shareAction}
        </div>
      )}
    </article>
  );
}
