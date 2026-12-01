import type { MatchStatus } from './types';
export interface DeliveryOffer {
 id: string; match_id: string; proposer_id: string; amount: number; currency: string;
 weight_kg: number | null; handover: string; status: 'pending' | 'accepted' | 'declined' | 'superseded';
 collection_date?: string | null; delivery_date?: string | null;
 created_at: string; responded_at: string | null; responder_id: string | null;
}
export function deliveryMilestone(status: MatchStatus): number {
 if (status === 'released') return 3;
 if (['picked_up','in_transit','delivered'].includes(status)) return 2;
 if (status === 'accepted' || status === 'escrow_paid') return 1;
 return 0;
}

export interface DeliveryBookingSummary {
 contents: string; weight_kg: number | null; depart_date: string; needed_by: string; offers: DeliveryOffer[];
}
/** Dates stay calendar dates; converting UTC midnight can move the day on phones. */
export function formatBookingDate(value: string | null | undefined, locale: string): string {
 if (!value) return '';
 const date = new Date(`${value}T12:00:00Z`);
 return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
export function validBookingDates(collection: string, delivery: string, today: string): boolean {
 const valid = (value: string) => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value && value >= today);
 return valid(collection) && valid(delivery) && (!collection || !delivery || collection <= delivery);
}

/** A quick choice changes only its own first line, preserving the member's arrangements. */
export function chooseHandover(current: string, choice: string, choices: string[]): string {
 const lines = current.split('\n');
 if (choices.includes(lines[0])) lines.shift();
 const rest = lines.join('\n').trim();
 return [choice, rest].filter(Boolean).join('\n');
}
