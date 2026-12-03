import type { MatchDetail } from './db';
import { isHistory } from './inbox';
import { filterTrackedParcels, trackingStage } from './parcelTracking';

export function dashboardOverview(matches: MatchDetail[], userId: string) {
  const pending = matches.filter(m => m.status === 'requested' && !isHistory(m));
  return {
    requests: pending.filter(m => m.requesterId !== userId)
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt) || a.id.localeCompare(b.id)),
    sentCount: pending.filter(m => m.requesterId === userId).length,
    // Closing a chat must never hide an active parcel or an unresolved problem.
    parcels: filterTrackedParcels(matches, 'active')
      .sort((a, b) => Number(trackingStage(b) === 'problem') - Number(trackingStage(a) === 'problem')),
  };
}
