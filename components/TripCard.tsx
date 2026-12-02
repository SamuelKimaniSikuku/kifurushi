"use client";

import { shoppingCopy } from '@/lib/locales/shopping';
import Link from "next/link";
import { BellRing, Calendar, Check, Pencil, Plane, Star } from "lucide-react";
import { Trip } from "@/lib/types";
import { label } from "@/lib/countries";
import { personHref } from "@/lib/people";
import { useLang, useT } from "@/lib/i18n";
import { reviewCopy } from "@/lib/locales/reviews";
import Avatar from "@/components/ui/Avatar";
import { categoryNames, parcelContentsCopy } from "@/lib/locales/parcelContents";
import ShareListing from "@/components/ShareListing";
import VerifiedBadge from "@/components/ui/VerifiedBadge";
import { safetyCopy } from "@/lib/locales/safety";
import { capacityCopy } from "@/lib/locales/capacity";
import type { ListingRequest } from "@/lib/listingRequests";
import { listingRequestCopy } from "@/lib/locales/listingRequests";
import RequestConversationLink from "@/components/RequestConversationLink";

export default function TripCard({
  trip,
  onRequest,
  requested,
  mine,
  pending = 0,
  working = false,
  detailsHref,
  request,
  viewerId,
  checkingRequest = false,
}: {
  trip: Trip;
  onRequest?: (trip: Trip) => void;
  requested?: boolean;
  mine?: boolean;
  pending?: number;
  working?: boolean;
  detailsHref?: string;
  request?: ListingRequest;
  viewerId?: string;
  checkingRequest?: boolean;
}) {
  const t = useT();
  const { lang } = useLang();
  const capacity = capacityCopy[lang];
  const rc = listingRequestCopy[lang];
  const full = trip.remainingKg <= 0;
  const date = new Date(`${trip.departDate}T12:00:00`).toLocaleDateString(lang, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const exampleKg = Math.min(5, trip.remainingKg);
  const anchorPrice = Number((trip.pricePerKg * exampleKg).toFixed(2));
  const capacityPct = Math.min(100, Math.max(0, Math.round((trip.remainingKg / Math.max(trip.spaceKg, 1)) * 100)));
  const shownCategories = trip.categoriesAccepted.slice(0, 3);
  const extraCategories = trip.categoriesAccepted.length - shownCategories.length;
  const shareAction = (
    <ShareListing
      url={`https://www.kifurushiapp.com/trips?open=${trip.id}`}
      text={t.browse.shareText(trip.fromCity, trip.toCity)}
    />
  );

  return (
    <article className="card card-lift group flex h-full min-w-0 flex-col gap-4 p-5">
      {trip.travelerVerified && trip.acceptsShopping && trip.shoppingReceiveBy && trip.shoppingReceiveBy>=new Date().toISOString().slice(0,10) && <span className="text-xs font-semibold text-leaf">{shoppingCopy[lang].badge} · {trip.shoppingReceiveBy}</span>}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Avatar name={trip.travelerName} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={personHref(trip.travelerName)}
                className="truncate rounded text-base font-semibold text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf focus-visible:ring-offset-2"
              >
                {trip.travelerName}
              </Link>
              {trip.travelerVerified ? (
                <VerifiedBadge small />
              ) : (
                <span className="inline-flex items-center rounded-full border border-line px-2 py-0.5 text-[11px] font-medium text-faint">
                  {t.experience.unverified}
                </span>
              )}
            </div>
            {trip.travelerRating !== null ? (
              <Link href={`${personHref(trip.travelerName)}#reviews`} className="mt-0.5 flex items-center gap-1 text-xs text-muted hover:underline">
                <Star
                  size={13}
                  strokeWidth={2}
                  className="shrink-0 fill-gold text-gold-deep"
                  aria-hidden
                />
                <span className="font-semibold text-ink">
                  {reviewCopy[lang].ratingLabel(trip.travelerRating.toFixed(1))}
                </span>
              </Link>
            ) : (
              <div className="mt-0.5 text-xs text-muted">
                {trip.tripsCompleted > 0 ? reviewCopy[lang].noReviews : t.experience.newTraveller}
              </div>
            )}
          </div>
        </div>

        <div className="w-28 shrink-0 text-right">
          <div className="font-display text-2xl font-extrabold leading-none text-forest">
            ${trip.pricePerKg}
            <span className="text-xs font-medium text-muted">/kg</span>
          </div>
          {!full && <div className="mt-1 text-xs text-muted">
            ~ ${anchorPrice} / {exampleKg} kg
          </div>}
          <div className="mt-1.5">
            <div className="text-sm text-muted">{full ? capacity.spaceToConfirm : t.experience.available(trip.remainingKg)}</div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-sand-deep">
              <div
                className="h-full rounded-full bg-leaf"
                style={{ width: `${capacityPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 break-words font-semibold text-ink">{trip.fromCity}</span>
          <span className="flex w-12 shrink-0 items-center gap-1.5" aria-hidden>
            <span className="flex-1 border-t border-dashed border-line-strong" />
            <Plane size={16} strokeWidth={2} className="shrink-0 rotate-45 text-clay" />
            <span className="flex-1 border-t border-dashed border-line-strong" />
          </span>
          <span className="min-w-0 flex-1 break-words text-right font-semibold text-ink">{trip.toCity}</span>
        </div>
        <div className="mt-1 text-xs text-muted">
          {label(trip.fromCountry)} → {label(trip.toCountry)}
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl bg-success-bg px-3 py-2.5 text-sm font-semibold text-forest">
        <Calendar size={17} strokeWidth={2} className="shrink-0" aria-hidden />
        <span>{t.experience.departs} <time dateTime={trip.departDate}>{date}</time></span>
      </div>

      {trip.notes && (
        <p className="line-clamp-2 text-sm text-muted">{trip.notes}</p>
      )}

      {full && <p className="rounded-xl bg-sand px-3 py-2 text-sm text-muted">{capacity.requestFullHelp}</p>}

      {trip.categoriesAccepted.length === 1 && trip.categoriesAccepted[0] === "certificates" && <p className="rounded-xl bg-success-bg px-3 py-2 text-sm font-semibold text-forest">🔒 {parcelContentsCopy[lang].locked}</p>}
      <div className="flex flex-wrap gap-1.5">
        {shownCategories.map((cat) => (
          <span key={cat} className="chip">
            {categoryNames[lang][cat]}
          </span>
        ))}
        {extraCategories > 0 && <span className="chip">+{extraCategories}</span>}
      </div>

      {mine ? (
        <div className="mt-auto space-y-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-line-strong px-2.5 py-1 text-[11px] font-semibold text-muted">
              {t.browse.yourTrip}
            </span>
            <Link
              href={`/post/trip?edit=${trip.id}`}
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
          {request ? <RequestConversationLink request={request} viewerId={viewerId} /> : <>
          {detailsHref && <Link href={detailsHref} className="btn-accent min-w-0 flex-1 px-3">{safetyCopy[lang].viewTrip}</Link>}
          {onRequest && (requested ? (
            <button
              type="button"
              disabled
              className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-success-bg px-3 py-2.5 text-sm font-semibold text-success"
            >
              <Check size={16} strokeWidth={2} className="shrink-0" aria-hidden />
              {t.browse.requestSent}
            </button>
          ) : (
            <button className="btn-accent min-w-0 flex-1 px-3" disabled={working || checkingRequest} onClick={() => onRequest(trip)}>
              {checkingRequest ? rc.checking : t.browse.requestTraveller}
            </button>
          ))}
          </>}
          {shareAction}
        </div>
      )}
    </article>
  );
}
