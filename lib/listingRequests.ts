import type { MatchStatus } from "./types";

export interface ListingRequest {
  id: string;
  tripId: string;
  parcelId: string;
  requesterId: string;
  status: MatchStatus;
  updatedAt: string;
}

/** Prefer a current conversation over older declined/cancelled attempts. */
function preferredRequest(requests: ListingRequest[]) {
  const closed = (request: ListingRequest) => ["declined", "cancelled", "released"].includes(request.status);
  return [...requests]
    .sort((a, b) => Number(closed(a)) - Number(closed(b)) || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))[0];
}

export function parcelRequestFor(requests: ListingRequest[], parcelId: string, tripId?: string) {
  return preferredRequest(requests.filter(request => request.parcelId === parcelId && (!tripId || request.tripId === tripId)));
}

export function tripRequestFor(requests: ListingRequest[], tripId: string, parcelId?: string) {
  return preferredRequest(requests.filter(request => request.tripId === tripId && (!parcelId || request.parcelId === parcelId)));
}
