"use client";

import Link from 'next/link';
import { ArrowRight, Check, List, MessageSquare, Package, Settings, Star } from 'lucide-react';
import type { MatchDetail } from '@/lib/db';
import { dashboardOverview } from '@/lib/dashboardOverview';
import { deliveryPath } from '@/lib/deliveryReturn';
import { useLang } from '@/lib/i18n';
import { dashboardCopy } from '@/lib/locales/dashboard';
import { trackingCopy } from '@/lib/locales/tracking';
import { nextJourneyStage, trackingStage } from '@/lib/parcelTracking';
import { displayWeight } from '@/lib/parcelContents';
import PlatformReviewInvitation from './PlatformReviewInvitation';

const textLink = 'inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-forest underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf';

export default function DashboardOverview({ matches, userId }: { matches: MatchDetail[]; userId: string }) {
  const { lang } = useLang(), s = dashboardCopy[lang], t = trackingCopy[lang];
  const { requests, parcels, sentCount } = dashboardOverview(matches, userId);

  return <div data-testid="dashboard-overview">
    <p className="mb-5 text-sm text-muted sm:text-base">{s.intro}</p>
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <section aria-labelledby="dashboard-requests" className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-x-3 px-5 pb-4 pt-5 sm:px-6">
          <div>
            <h2 id="dashboard-requests" className="flex items-center gap-2 text-lg font-bold text-forest">
              {s.requests}{requests.length > 0 && <span className="rounded-full bg-warn-bg px-2.5 py-0.5 font-body text-xs text-warn">{requests.length}</span>}
            </h2>
            <p className="mt-1 text-sm text-muted">{s.requestsHint}</p>
          </div>
          <a href="#deliveries" className={textLink}>{s.allChats}<ArrowRight size={15} aria-hidden /></a>
        </div>
        {requests.length ? <ul className="divide-y divide-line border-t border-line">
          {requests.slice(0, 3).map(m => <li key={m.id} className="px-5 py-4 sm:px-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sand-deep font-semibold text-forest" aria-hidden>{m.counterpartyName.trim().split(/\s+/).slice(0, 2).map(n => n[0]).join('')}</span>
              <div className="min-w-0 flex-1">
                <h3 className="break-words font-body text-sm font-semibold text-ink">{m.counterpartyName}</h3>
                <p className="mt-1 break-words text-sm text-muted">{m.route}</p>
                {m.parcelTitle && <p className="mt-1 line-clamp-2 break-words text-sm text-muted">{m.parcelTitle}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <a href={deliveryPath(m.id)} className="btn-primary px-4 text-sm">{s.reviewRequest}<ArrowRight size={15} aria-hidden /></a>
                  <a href={deliveryPath(m.id, 'messages')} className={textLink}><MessageSquare size={15} aria-hidden />{s.reply}</a>
                </div>
              </div>
            </div>
          </li>)}
        </ul> : <div className="border-t border-line px-5 py-8 sm:px-6">
          <span className="mb-3 inline-flex rounded-full bg-success-bg p-2 text-leaf"><Check size={20} aria-hidden /></span>
          <p className="font-semibold text-forest">{s.noRequests}</p>
          <p className="mt-1 max-w-sm text-sm text-muted">{s.noRequestsHint}</p>
        </div>}
        {(requests.length > 3 || sentCount > 0) && <div className="flex flex-col items-start border-t border-line bg-sand/50 px-5 py-2 sm:px-6">
          {requests.length > 3 && <a href="#deliveries" className={textLink}>{s.moreRequests(requests.length)}<ArrowRight size={15} aria-hidden /></a>}
          {sentCount > 0 && <a href="#deliveries" className={`${textLink} text-muted`}>{s.sent(sentCount)}<ArrowRight size={15} className="shrink-0" aria-hidden /></a>}
        </div>}
      </section>

      <section aria-labelledby="dashboard-parcels" className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-x-3 px-5 pb-4 pt-5 sm:px-6">
          <div>
            <h2 id="dashboard-parcels" className="flex items-center gap-2 text-lg font-bold text-forest">{s.parcels}{parcels.length > 0 && <span className="rounded-full bg-success-bg px-2.5 py-0.5 font-body text-xs">{parcels.length}</span>}</h2>
            <p className="mt-1 text-sm text-muted">{s.parcelsHint}</p>
          </div>
          <a href="#tracking" className={textLink}>{s.allParcels}<ArrowRight size={15} aria-hidden /></a>
        </div>
        {parcels.length ? <ul className="divide-y divide-line border-t border-line">
          {parcels.slice(0, 3).map(m => {
            const stage = trackingStage(m);
            const action = stage === 'problem' ? s.details : stage === 'arrived' && m.role === 'sender' && m.canReportReceipt ? s.receipt : nextJourneyStage(m) ? s.update : t.track;
            return <li key={m.id} className="px-5 py-4 sm:px-6">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success-bg text-leaf"><Package size={20} aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="min-w-0 break-words font-body text-sm font-semibold text-ink">{m.parcelTitle || t.parcel}</h3>
                    <span className={`rounded-md px-2 py-1 text-xs font-medium ${stage === 'problem' ? 'bg-warn-bg text-warn' : 'bg-success-bg text-forest'}`}>{t[stage]}</span>
                  </div>
                  <p className="mt-1 break-words text-sm text-muted">{m.route}{m.parcelWeightKg != null ? ` · ${displayWeight(m.parcelWeightKg)}` : ''}</p>
                  <p className="mt-1 break-words text-xs text-muted">{m.role === 'traveler' ? t.carrying : t.sending} {m.counterpartyName}</p>
                  <div className="mt-1 flex flex-wrap gap-x-4">
                    <a href={deliveryPath(m.id)} className={textLink}>{action}<ArrowRight size={15} aria-hidden /></a>
                    <a href={deliveryPath(m.id, 'messages')} className={textLink}><MessageSquare size={15} aria-hidden />{t.openChat}</a>
                  </div>
                </div>
              </div>
            </li>;
          })}
        </ul> : <div className="border-t border-line px-5 py-8 sm:px-6">
          <span className="mb-3 inline-flex rounded-xl bg-success-bg p-2 text-leaf"><Package size={20} aria-hidden /></span>
          <p className="font-semibold text-forest">{s.noParcels}</p>
          <p className="mt-1 max-w-sm text-sm text-muted">{s.noParcelsHint}</p>
          <div className="mt-3 flex flex-wrap gap-x-4">
            <Link href="/trips" className={textLink}>{s.findTraveller}<ArrowRight size={15} aria-hidden /></Link>
            <Link href="/parcels" className={textLink}>{s.findParcel}<ArrowRight size={15} aria-hidden /></Link>
          </div>
        </div>}
      </section>
    </div>

    <nav aria-label={s.yourAccount} className="my-5 flex flex-wrap items-center gap-x-6 gap-y-1 px-1">
      <Link href="/dashboard/listings" className={textLink}><List size={16} aria-hidden />{s.listings}</Link>
      <a href="#ratings" className={textLink}><Star size={16} aria-hidden />{s.reviews}</a>
      <a href="#account" className={textLink}><Settings size={16} aria-hidden />{s.account}</a>
    </nav>
    {matches.some(m => trackingStage(m) === 'delivered') && <PlatformReviewInvitation userId={userId} compact />}
  </div>;
}
