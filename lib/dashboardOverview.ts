import type { MatchDetail } from './db';
import { isHistory } from './inbox';
import { filterTrackedParcels, trackingStage } from './parcelTracking';

/** Use the original request date, never the date of a later chat/status update. */
export function requestAge(createdAt: string | undefined, now = Date.now()) {
  const timestamp = Date.parse(createdAt ?? '');
  if (!Number.isFinite(timestamp)) return null;
  const hours = Math.max(0, Math.floor((now - timestamp) / 3600000));
  return hours < 24 ? { value: hours, unit: 'hour' as const } : { value: Math.floor(hours / 24), unit: 'day' as const };
}

export function dashboardOverview(matches: MatchDetail[], userId: string) {
  const pending = matches.filter(m => m.status === 'requested' && !isHistory(m));
  return {
    requests: pending.filter(m => m.requesterId !== userId)
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt) || a.id.localeCompare(b.id)),
    sent: pending.filter(m => m.requesterId === userId)
      .sort((a, b) => (a.createdAt ?? a.updatedAt).localeCompare(b.createdAt ?? b.updatedAt) || a.id.localeCompare(b.id)),
    // Closing a chat must never hide an active parcel or an unresolved problem.
    parcels: filterTrackedParcels(matches, 'active')
      .sort((a, b) => Number(trackingStage(b) === 'problem') - Number(trackingStage(a) === 'problem')),
  };
}
