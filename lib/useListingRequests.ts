"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMyListingRequests } from "./db";
import { parcelRequestFor, tripRequestFor, type ListingRequest } from "./listingRequests";

export function useListingRequests(userId: string | undefined, authLoading: boolean, reload = 0) {
  const currentUser = useRef(userId);
  currentUser.current = userId;
  const generation = useRef(0);
  const [state, setState] = useState<{ userId?: string; items: ListingRequest[]; ready: boolean; error: boolean }>({ items: [], ready: false, error: false });
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    if (!userId) return [];
    setState(previous => ({ userId, items: previous.userId === userId ? previous.items : [], ready: false, error: false }));
    try {
      const items = await fetchMyListingRequests(userId);
      if (currentUser.current !== userId) throw new Error("Session changed");
      if (generation.current === request) setState({ userId, items, ready: true, error: false });
      return items;
    } catch (error) {
      if (currentUser.current === userId && generation.current === request) {
        setState(previous => ({ ...previous, ready: false, error: true }));
      }
      throw error;
    }
  }, [userId]);

  useEffect(() => {
    if (authLoading) return;
    if (!userId) { setState({ items: [], ready: true, error: false }); return; }
    const update = () => { void refresh().catch(() => {}); };
    const visible = () => { if (document.visibilityState === "visible") update(); };
    update();
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", visible);
    return () => {
      generation.current++;
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [userId, authLoading, reload, refresh]);

  const items = state.userId === userId ? state.items : [];
  return {
    forParcel: (parcelId: string, tripId?: string) => parcelRequestFor(items, parcelId, tripId),
    forTrip: (tripId: string, parcelId?: string) => tripRequestFor(items, tripId, parcelId),
    loading: authLoading || (!!userId && (state.userId !== userId || !state.ready)),
    error: !!userId && state.userId === userId && state.error,
    refresh,
  };
}
