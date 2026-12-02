"use client";
import { useState } from 'react';
import Link from 'next/link';
import { Check, Plane } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { journeyCopy } from '@/lib/locales/journey';
import { estimatedCarryingFee, sameCities } from '@/lib/matching';
import { formatBookingDate } from '@/lib/deliveryOffers';
import { personHref } from '@/lib/people';
import { reviewCopy } from '@/lib/locales/reviews';
import type { ParcelRequest, Trip } from '@/lib/types';
import { tripRequestFor, type ListingRequest } from '@/lib/listingRequests';
import RequestConversationLink from './RequestConversationLink';

export default function TravellerSuggestions({ parcel, trips, busy, requests, viewerId, onRequest }: {
 parcel: ParcelRequest; trips: Trip[]; busy: boolean; requests: ListingRequest[]; viewerId: string; onRequest: (tripId: string) => void;
}) {
 const {lang} = useLang(), s = journeyCopy[lang];
 const [expanded, setExpanded] = useState(false);
 const locale = lang === 'fr' ? 'fr-FR' : lang === 'sw' ? 'sw-KE' : 'en-GB';
 const money = (amount: number) => new Intl.NumberFormat(locale, { style:'currency', currency:'USD', currencyDisplay:'code' }).format(amount);
 return <div className="mt-4">
  <div className="space-y-3">{(expanded ? trips : trips.slice(0,3)).map(trip => {
   const estimate = estimatedCarryingFee(parcel, trip);
   const request = tripRequestFor(requests, trip.id, parcel.id);
   const capacity = parcel.weightKg == null ? s.weightCheck : trip.remainingKg >= parcel.weightKg ? s.spaceFit : s.spaceCheck;
   return <article key={trip.id} className="card p-5" aria-label={`${trip.travelerName}: ${trip.fromCity} → ${trip.toCity}`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
     <div><h3 className="font-semibold text-forest"><Link href={personHref(trip.travelerName)} className="hover:underline">{trip.travelerName}</Link></h3><p className="mt-1 text-xs text-muted">{trip.travelerVerified ? s.verified : s.unverified}</p>{trip.travelerRating != null && <Link href={`${personHref(trip.travelerName)}#reviews`} className="mt-1 inline-block text-xs text-forest underline">⭐ {reviewCopy[lang].ratingLabel(trip.travelerRating.toFixed(1))}</Link>}</div>
     <div><p className="text-xs text-muted">{s.estimated}</p><p className="text-xl font-bold text-forest">{estimate == null ? s.weightUnknown : money(estimate)}</p><p className="text-xs text-muted">{parcel.weightKg != null ? `${parcel.weightKg} kg × ` : ''}{money(trip.pricePerKg)}/kg</p></div>
    </div>
    <p className="mt-4 flex items-center gap-2 font-semibold"><Plane size={17} aria-hidden/>{trip.fromCity} → {trip.toCity}</p>
    <p className="mt-1 text-sm text-muted">{formatBookingDate(trip.departDate, locale)}</p>
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
     {[sameCities(parcel,trip) ? s.cities : s.countryRoute, s.dateFit, s.itemsFit, capacity].map(reason => <li key={reason} className="flex items-center gap-1"><Check size={13} aria-hidden/>{reason}</li>)}
    </ul>
    {trip.notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-muted">{trip.notes}</p>}
    {request ? <RequestConversationLink request={request} viewerId={viewerId} className="mt-4 w-full sm:w-auto" /> : <button type="button" className="btn-primary mt-4 w-full min-h-11 sm:w-auto" disabled={busy} onClick={() => onRequest(trip.id)}>{s.request}</button>}
   </article>;
  })}</div>
  <p className="mt-3 text-xs text-muted">{s.estimateHelp}</p>
  {trips.length > 3 && <button className="btn-ghost mt-4" onClick={() => setExpanded(!expanded)}>{expanded ? s.fewer : `${s.more} (${trips.length - 3})`}</button>}
 </div>;
}
