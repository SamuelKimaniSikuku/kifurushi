import type { MatchDetail } from './db';
export type JourneyStage = 'collected' | 'in_transit' | 'arrived';
export type JourneyReport = { stage: JourneyStage; createdAt: string };
export type TrackingStage = 'requested' | 'accepted' | JourneyStage | 'delivered' | 'closed' | 'problem';
const moving: JourneyStage[] = ['collected', 'in_transit', 'arrived'];
export function trackingStage(m: Pick<MatchDetail, 'status' | 'receiptOutcome' | 'journey' | 'trackingReceipt' | 'journeyHeld'>): TrackingStage {
  if (m.status === 'cancelled' || m.status === 'declined') return 'closed';
  if (m.status === 'requested') return 'requested';
  const receipt = m.trackingReceipt ?? m.receiptOutcome;
  if (m.journeyHeld || m.status === 'disputed' || receipt === 'missing_items' || receipt === 'not_received') return 'problem';
  if (receipt === 'received' || m.status === 'released') return 'delivered';
  const official = m.status === 'delivered' ? 2 : m.status === 'in_transit' ? 1 : m.status === 'picked_up' ? 0 : -1;
  const reported = Math.max(-1, ...(m.journey ?? []).map(r => moving.indexOf(r.stage)));
  return moving[Math.max(official, reported)] ?? 'accepted';
}
export function nextJourneyStage(m: MatchDetail): JourneyStage | null {
  if (m.role !== 'traveler' || m.receiptOutcome || m.trackingReceipt || m.journeyHeld || ['requested','cancelled','declined','disputed','released'].includes(m.status)) return null;
  const stage = trackingStage(m);
  return stage === 'accepted' ? 'collected' : stage === 'collected' ? 'in_transit' : stage === 'in_transit' ? 'arrived' : null;
}
export type TrackingFilter = 'active' | 'moving' | 'completed';
export function filterTrackedParcels(matches: MatchDetail[], filter: TrackingFilter) {
  return matches.filter(m => {
    const stage = trackingStage(m);
    if (filter === 'completed') return stage === 'delivered';
    if (filter === 'moving') return moving.includes(stage as JourneyStage);
    return !['requested','closed','delivered'].includes(stage);
  }).sort((a,b) => (b.journey?.at(-1)?.createdAt ?? b.updatedAt).localeCompare(a.journey?.at(-1)?.createdAt ?? a.updatedAt));
}
export type DashboardSection = 'overview' | 'deliveries' | 'tracking' | 'ratings' | 'account';
export function dashboardSection(hash: string): DashboardSection {
  const h = hash.replace(/^#/, '');
  if (h === 'ratings' || h.startsWith('review-')) return 'ratings';
  if (h === 'account' || h === 'whatsapp') return 'account';
  if (h === 'tracking' || h === 'in-transit') return 'tracking';
  if (h === 'deliveries' || h === 'chats' || h === 'unread' || h.startsWith('delivery-') || h.startsWith('messages-')) return 'deliveries';
  return 'overview';
}
