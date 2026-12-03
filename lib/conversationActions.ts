import type { MatchDetail } from './db';

export type CancellationReason = 'found_someone_else' | 'no_longer_needed' | 'plans_changed' | 'other';
export function cancellationOption(m: MatchDetail): 'ordinary' | 'collection_correction' | null {
  if (!['requested', 'accepted', 'escrow_paid'].includes(m.status) || m.journeyHeld || m.trackingReceipt || m.receiptOutcome) return null;
  if (m.journey?.some(j => j.stage === 'in_transit' || j.stage === 'arrived')) return null;
  if (m.journey?.some(j => j.stage === 'collected')) return m.role === 'traveler' ? 'collection_correction' : null;
  return 'ordinary';
}
