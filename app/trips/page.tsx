"use client";
import { acceptsShopping } from '@/lib/shopping';
import { acceptsContents } from "@/lib/parcelContents";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package, RefreshCw } from "lucide-react";
import TripCard from "@/components/TripCard";
import QuickRequest from "@/components/QuickRequest";
import BrowseFilters from "@/components/BrowseFilters";
import ListingError from "@/components/ListingError";
import RequestStatusError from "@/components/RequestStatusError";
import { useListingRequests } from "@/lib/useListingRequests";
import { tripRequestFor } from "@/lib/listingRequests";
import { conversationHref } from "@/lib/matching";
import { postHref } from "@/lib/routes";
import { useBrowseFilters } from "@/lib/useBrowseFilters";
import Toast from "@/components/ui/Toast";
import SkeletonCard from "@/components/ui/SkeletonCard";
import EmptyState from "@/components/ui/EmptyState";
import {
  fetchTrips, fetchMyOpenParcels, requestMatch, fetchAttention, type Attention,
} from "@/lib/db";
import { useContactGate } from "@/lib/useContactGate";
import { useLang, useT } from "@/lib/i18n";
import { useSession } from "@/lib/auth";
import { Trip } from "@/lib/types";
import { safetyCopy } from "@/lib/locales/safety";
import { filterUpcomingTrips, laterDepartures } from "@/lib/tripDiscovery";
import { deliveryCostCopy } from "@/lib/locales/deliveryCosts";

function TripsContent() {
  const router = useRouter();
  const gate = useContactGate();
  const t = useT();
  const { lang } = useLang();
  const s = safetyCopy[lang];
  const { session, loading: authLoading } = useSession();
  const [attention, setAttention] = useState<Attention | null>(null);
  const [quickTrip, setQuickTrip] = useState<Trip | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const browse = useBrowseFilters("/trips");
  const { from, to, date, month, sort, shoppingOnly } = browse.filters;
  const x = t.experience;
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [toast, setToast] = useState("");
  const [loaded, setLoaded] = useState(false);
  const requests = useListingRequests(session?.userId, authLoading, reload);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (session) fetchAttention().then(setAttention).catch(() => {});
  }, [session]);

  useEffect(() => {
    let active = true;
    setLoaded(false);
    setLoadError(false);
    fetchTrips()
      .then((items) => { if (active) setTrips(items); })
      .catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [reload]);

  const filtered = useMemo(() =>
    filterUpcomingTrips(trips, { from, to, date, month, sort, shoppingOnly }),
    [trips, from, to, date, month, sort, shoppingOnly]
  );
  const later = useMemo(() => laterDepartures(trips, from, to, date, undefined, shoppingOnly), [trips, from, to, date, shoppingOnly]);

  async function handleRequest(trip: Trip) {
    if (requesting) return;
    setRequesting(true);
    try {
      if (!(await gate())) return;
      const existing = tripRequestFor(await requests.refresh(), trip.id);
      if (existing) { router.push(conversationHref(existing.id)); return; }
      // A match joins this trip to a parcel going the SAME way. Reuse one
      // of mine on that route if it exists; otherwise collect just the
      // parcel details, with the route inherited from the trip.
      // Reuse a parcel on this route and date. Weight can be negotiated
      // in chat; capacity is checked when the request is accepted.
      const mine = await fetchMyOpenParcels();
      const fits = mine.find(
        (p) =>
          p.fromCountry === trip.fromCountry &&
          p.toCountry === trip.toCountry &&
          p.date >= trip.departDate && acceptsShopping(trip,p) && acceptsContents(trip.categoriesAccepted, p.categories)
      );
      if (!fits) {
        setQuickTrip(trip);
        return;
      }
      const outcome = await requestMatch(trip.id, fits.id);
      await requests.refresh().catch(() => {});
      setToast(outcome === "created"
        ? `Request sent to ${trip.travelerName} — you can chat with them from your dashboard now.`
        : "You already have a conversation for this trip. Open it from your dashboard.");
    } catch {
      setToast("Could not send the request — please try again.");
    } finally {
      setRequesting(false);
    }
  }


  // A shared link (?open=<id>) lands scrolled to that exact listing,
  // briefly ringed so the eye finds it in the grid.
  useEffect(() => {
    if (!loaded) return;
    const openId = new URLSearchParams(window.location.search).get("open");
    if (!openId || !/^[0-9a-f-]{36}$/.test(openId)) return;
    const el = document.getElementById(`listing-${openId}`);
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    el.classList.add("ring-2", "ring-leaf", "ring-offset-4", "ring-offset-sand");
    const timer = setTimeout(
      () => el.classList.remove("ring-2", "ring-leaf", "ring-offset-4", "ring-offset-sand"),
      4000
    );
    return () => clearTimeout(timer);
  }, [loaded]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div><p className="section-eyebrow">{x.send}</p><h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-forest md:text-4xl">{t.browse.tripsTitle}</h1><p className="mt-3 max-w-2xl text-base text-muted">{x.browseTripsSub}</p></div>
        <Link href={postHref("parcel", { from, to })} className="btn-primary"><Package size={18} aria-hidden />{x.postParcel}</Link>
      </div>
      <BrowseFilters kind="trips" {...browse} />
      {requests.error && <RequestStatusError retry={requests.refresh} />}
      <Link href={`/compare-delivery-costs?${new URLSearchParams({ from, to })}`} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-forest underline underline-offset-4">{deliveryCostCopy[lang].averageLink}</Link>
      {!date && !month && <p className="mt-3 text-sm text-muted">{s.anyDate}</p>}

      {!loaded ? (
        <div aria-busy="true" aria-label={x.loading} className="mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : loadError ? <ListingError retry={() => setReload((count) => count + 1)} /> : (
        <>
          {date && later.length > 0 && <div className="mt-6 rounded-2xl border border-line bg-white p-5">
            <p className="font-semibold text-forest">{s.later}</p><p className="mt-1 text-sm text-muted">{s.laterNote}</p>
            <div className="mt-3 flex flex-wrap gap-2">{Array.from(new Set(later.map((trip) => trip.departDate))).slice(0, 4).map((day) => <time key={day} dateTime={day} className="chip">{new Date(`${day}T12:00:00`).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" })}</time>)}</div>
            <button type="button" className="btn-ghost mt-3" disabled={browse.pending} onClick={() => browse.update({ date: "" })}>{s.seeLater}</button>
          </div>}
          <div className="mt-7 flex flex-wrap items-end justify-between gap-4">
            <div><p aria-live="polite" className="text-base font-semibold">{x.resultTrips(filtered.length)}</p><p className="mt-1 text-sm text-muted">{x.usd}</p></div>
            <div className="flex items-end gap-2">
              <div><label htmlFor="trips-sort" className="field-label">{x.sort}</label><select id="trips-sort" className="field" disabled={browse.pending} value={sort === "price" ? sort : "date"} onChange={(e) => browse.update({ sort: e.target.value as "date" | "price" })}><option value="date">{x.soonest}</option><option value="price">{x.cheapest}</option></select></div>
              <button type="button" onClick={() => setReload((count) => count + 1)} className="btn-ghost h-12 w-12 px-0" aria-label={x.retry}><RefreshCw size={17} aria-hidden /></button>
            </div>
          </div>

          {filtered.length > 0 ? (
            <div className="mt-4 grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((t) => (
                <div key={t.id} id={`listing-${t.id}`} className="min-w-0 rounded-3xl">
                  <TripCard
                    trip={t}
                    onRequest={handleRequest}
                    request={requests.forTrip(t.id)}
                    viewerId={session?.userId}
                    checkingRequest={requests.loading}
                    working={requesting}
                    mine={!!session && t.travelerId === session.userId}
                    pending={attention?.byTrip[t.id] ?? 0}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4">
              <EmptyState
                title={x.emptyTrips}
                body={x.emptyTripsBody}
              >
                <Link href={postHref("parcel", { from, to })} className="btn-primary">
                  {x.postParcel}
                </Link>
                {month || date ? <button type="button" className="btn-ghost" onClick={() => browse.update({ date: "", month: "" })}>
                  {x.showAnyDate}
                </button> : <button type="button" className="btn-ghost" onClick={browse.clear}>
                  {x.clear}
                </button>}
              </EmptyState>
            </div>
          )}
        </>
      )}

      {quickTrip && (
        <QuickRequest
          trip={quickTrip}
          onClose={() => setQuickTrip(null)}
          onDone={() => {
            const name = quickTrip.travelerName;
            void requests.refresh().catch(() => {});
            setQuickTrip(null);
            setToast(`Request sent to ${name} — you can chat with them from your dashboard now.`);
          }}
        />
      )}

      {toast && <Toast message={toast} onClose={() => setToast("")} />}
    </div>
  );
}

export default function TripsPage() {
  return <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-10"><SkeletonCard /></div>}><TripsContent /></Suspense>;
}
