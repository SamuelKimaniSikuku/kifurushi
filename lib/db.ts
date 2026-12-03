"use client";
import type { JourneyReport, JourneyStage } from './parcelTracking';


// Supabase-backed data layer for the marketplace: trips, parcels, matches
// (via the server-side state-machine RPCs), transit updates, reviews and
// person profiles. RLS is the enforcement layer — these functions just
// shape the calls.

import { supabase } from "./supabase";
import {
  Trip, ParcelRequest, MatchStatus, ParcelCategory, TransitUpdate, Review,
  Message,
} from "./types";
import { acceptsShopping, shoppingParcelSchema } from './shopping';
import { acceptsContents } from "./parcelContents";
import { personSlug } from "./people";
import { briefDeclaration, declarationSchema, type DeclarationDraft } from "./parcelSafety";
import { parcelSchema, reviewSchema, tripCapacitySchema } from "./validation";
import type { ListingRequest } from "./listingRequests";

// ---------------------------------------------------------------------------
// Row mappers. Profile joins power the display fields (name, badge, rating).
// ---------------------------------------------------------------------------

interface ProfileRow {
  id: string;
  full_name: string;
  id_verified: boolean;
  rating: number | null;
  deliveries_completed: number;
}

interface TripRow {
  id: string;
  traveler_id: string;
  from_country: string;
  from_city: string;
  to_country: string;
  to_city: string;
  depart_date: string;
  space_kg: number;
  booked_kg: number;
  remaining_kg: number;
  price_per_kg: number;
  notes: string | null;
  categories: string[] | null;
  accepts_shopping?: boolean;
  shopping_receive_by?: string | null;
  created_at: string;
  profile: ProfileRow | null;
}

interface ParcelRow {
  id: string;
  sender_id: string;
  from_country: string;
  from_city: string;
  to_country: string;
  to_city: string;
  needed_by: string;
  weight_kg: number | null;
  categories: string[] | null;
  description: string;
  purchase_mode?: 'parcel' | 'online_purchase';
  product_url?: string | null;
  item_count: number | null;
  package_type: ParcelRequest["packageType"];
  weight_kind: ParcelRequest["weightKind"];
  budget_usd: number;
  created_at: string;
  profile: ProfileRow | null;
}

const PROFILE_COLS = "id, full_name, id_verified, rating, deliveries_completed";

function mapTrip(row: TripRow): Trip {
  const p: ProfileRow | null = row.profile ?? null;
  return {
    id: row.id,
    travelerId: row.traveler_id,
    travelerName: p?.full_name ?? "Member",
    travelerVerified: p?.id_verified ?? false,
    travelerRating: p?.rating == null ? null : Number(p.rating),
    tripsCompleted: p?.deliveries_completed ?? 0,
    fromCountry: row.from_country,
    fromCity: row.from_city,
    toCountry: row.to_country,
    toCity: row.to_city,
    departDate: row.depart_date,
    acceptsShopping: row.accepts_shopping ?? false, shoppingReceiveBy: row.shopping_receive_by ?? null,
    spaceKg: Number(row.space_kg),
    bookedKg: Number(row.booked_kg ?? 0),
    remainingKg: Number(row.remaining_kg ?? row.space_kg),
    pricePerKg: Number(row.price_per_kg),
    notes: row.notes ?? "",
    categoriesAccepted: (row.categories ?? []) as ParcelCategory[],
    createdAt: row.created_at,
  };
}

function mapParcel(row: ParcelRow): ParcelRequest {
  const p: ProfileRow | null = row.profile ?? null;
  return {
    id: row.id,
    senderId: row.sender_id,
    senderName: p?.full_name ?? "Member",
    senderVerified: p?.id_verified ?? false,
    senderRating: p?.rating == null ? null : Number(p.rating),
    fromCountry: row.from_country,
    fromCity: row.from_city,
    toCountry: row.to_country,
    toCity: row.to_city,
    neededBy: row.needed_by,
    weightKg: row.weight_kg == null ? null : Number(row.weight_kg),
    categories: (row.categories ?? []) as ParcelCategory[],
    description: row.description,
    purchaseMode: row.purchase_mode ?? 'parcel', productUrl: row.product_url ?? null,
    itemCount: row.item_count ?? null, packageType: row.package_type ?? null, weightKind: row.weight_kind ?? null,
    budgetUsd: Number(row.budget_usd),
    createdAt: row.created_at,
  };
}

// ---------------------------------------------------------------------------
// Trips
// ---------------------------------------------------------------------------

const TRIP_SELECT = `*, profile:profiles!trips_traveler_id_fkey(${PROFILE_COLS})`;
const PARCEL_SELECT = `*, profile:profiles!parcels_sender_id_fkey(${PROFILE_COLS})`;

export async function fetchTrips(): Promise<Trip[]> {
  const { data, error } = await supabase
    .from("trips")
    .select(TRIP_SELECT)
    .eq("status", "open")
    .gte("depart_date", new Date().toISOString().slice(0, 10))
    .order("depart_date", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as unknown as TripRow[]).map(mapTrip);
}

export interface NewTrip {
  fromCountry: string;
  fromCity: string;
  toCountry: string;
  toCity: string;
  departDate: string;
  spaceKg: number;
  pricePerKg: number;
  notes: string;
  categoriesAccepted: ParcelCategory[];
  acceptsShopping?: boolean; shoppingReceiveBy?: string | null;
}

export async function addTrip(t: NewTrip): Promise<string> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new Error("Not signed in");
  const { data, error } = await supabase.from("trips").insert({
    traveler_id: uid,
    from_country: t.fromCountry,
    from_city: t.fromCity,
    to_country: t.toCountry,
    to_city: t.toCity,
    depart_date: t.departDate,
    space_kg: t.spaceKg,
    price_per_kg: t.pricePerKg,
    notes: t.notes || null,
    categories: t.categoriesAccepted,
    accepts_shopping: t.acceptsShopping ?? false, shopping_receive_by: t.acceptsShopping ? t.shoppingReceiveBy : null,
  }).select("id").single();
  if (error) {
    await reportIncident("listing_post_failed", "A member could not post a trip", {
      code: error.code,
      message: error.message,
    });
    throw error;
  }
  return data!.id;
}

// ---------------------------------------------------------------------------
// Parcels
// ---------------------------------------------------------------------------

export async function fetchParcels(): Promise<ParcelRequest[]> {
  const { data, error } = await supabase
    .from("parcels")
    .select(PARCEL_SELECT)
    .eq("status", "open")
    .gte("needed_by", new Date().toISOString().slice(0, 10))
    .order("needed_by", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as unknown as ParcelRow[]).map(mapParcel);
}

// ---------------------------------------------------------------------------
// MONEY
// Kifurushi never touches the fee — it's agreed and paid directly between the
// two people — so the database only knows the budget posted on the parcel.
// Every figure here is therefore an estimate and is labelled as one.
// ---------------------------------------------------------------------------

export interface MoneyTotals {
  carriedCount: number;
  earned: number;
  sentCount: number;
  spent: number;
  /** What the same parcels would have cost by courier at $14/kg. */
  courierEquivalent: number;
}

export async function fetchMoneyTotals(): Promise<MoneyTotals | null> {
  const { data, error } = await supabase.rpc("my_money_totals");
  if (error) return null;
  const r = (data as Record<string, number>[] | null)?.[0];
  if (!r) return null;
  return {
    carriedCount: Number(r.carried_count ?? 0),
    earned: Number(r.earned_estimate ?? 0),
    sentCount: Number(r.sent_count ?? 0),
    spent: Number(r.spent_estimate ?? 0),
    courierEquivalent: Number(r.courier_estimate ?? 0),
  };
}

export interface LeaderLine {
  kind: "earned" | "saved";
  name: string;
  slug: string;
  amount: number;
  deliveries: number;
}

export interface ParcelVolume {
  total: number;
  parcels: number;
}

/** Total value of every parcel ever posted — the live homepage counter. */
export async function fetchParcelVolume(): Promise<ParcelVolume | null> {
  const { data, error } = await supabase.rpc("parcel_volume");
  if (error) return null;
  const r = (data as Record<string, number>[] | null)?.[0];
  if (!r) return null;
  return { total: Number(r.total), parcels: Number(r.parcels) };
}

/**
 * Empty until a code-confirmed delivery between two different people exists —
 * a leaderboard of self-dealt numbers would be an advert, not proof.
 */
export async function fetchLeaderboard(): Promise<LeaderLine[]> {
  const { data, error } = await supabase.rpc("leaderboard");
  if (error) return [];
  return ((data as Record<string, unknown>[] | null) ?? []).map((r) => ({
    kind: r.kind as "earned" | "saved",
    name: String(r.full_name),
    slug: personSlug(String(r.full_name)),
    amount: Number(r.amount),
    deliveries: Number(r.deliveries),
  }));
}

/**
 * The trips a sender could request RIGHT NOW instead of posting a parcel and
 * waiting. Requests can discuss extra capacity; only acceptance reserves space.
 * Keep the corridor/date rules and exclude the sender's own trips.
 */
export async function fetchFittingTrips(
  fromCountry: string,
  toCountry: string,
  neededBy: string,
  weightKg: number
): Promise<Trip[]> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  const today = new Date().toISOString().slice(0, 10);

  let q = supabase
    .from("trips")
    .select(TRIP_SELECT)
    .eq("status", "open")
    .eq("from_country", fromCountry)
    .eq("to_country", toCountry)
    .gte("depart_date", today)
    .order("depart_date", { ascending: true })
    .limit(100);
  if (neededBy) q = q.lte("depart_date", neededBy);

  const { data, error } = await q;
  if (error) return [];
  return ((data ?? []) as unknown as TripRow[])
    .map(mapTrip)
    .filter((t) => t.travelerId !== uid)
    .sort((a,b) => Number(b.remainingKg > 0 && b.remainingKg >= weightKg) - Number(a.remainingKg > 0 && a.remainingKg >= weightKg) || a.departDate.localeCompare(b.departDate))
    .slice(0, 3);
}

/** Server-controlled ID status; never infer verification from auth metadata. */
export async function fetchMyIdentityVerified(): Promise<boolean> {
  const { data: auth, error: authError } = await supabase.auth.getSession();
  if (authError) throw authError;
  if (!auth.session?.user.id) return false;
  const { data, error } = await supabase.from('profiles').select('id_verified').eq('id', auth.session.user.id).maybeSingle();
  if (error) throw error;
  return data?.id_verified === true;
}

/** The parcels already waiting for whoever posts a trip on this route. */
export async function fetchWaitingParcels(
  fromCountry: string,
  toCountry: string,
  departDate: string,
  categories?: ParcelCategory[],
  shopping?: {acceptsShopping:boolean;shoppingReceiveBy:string}
): Promise<ParcelRequest[]> {
  const travelerVerified = shopping?.acceptsShopping ? await fetchMyIdentityVerified() : false;
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  const floor = departDate || new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from("parcels")
    .select(PARCEL_SELECT)
    .eq("status", "open")
    .eq("from_country", fromCountry)
    .eq("to_country", toCountry)
    .gte("needed_by", floor)
    .order("needed_by", { ascending: true })
    .limit(100);
  if (error) return [];
  return ((data ?? []) as unknown as ParcelRow[])
    .map(mapParcel)
    .filter((p) => p.senderId !== uid && acceptsShopping({...shopping,travelerVerified},p) && (!categories || acceptsContents(categories,p.categories)))
    .slice(0, 3);
}

// ---------------------------------------------------------------------------
// CORRIDOR FIT
// The database refuses a match whose flight lands after the parcel's deadline,
// which is correct but late: by then someone has already posted a trip that
// can't carry the thing they were hoping to carry. These two look at the
// corridor while the form is still open, so the date can be fixed before it
// costs anyone a match.
// ---------------------------------------------------------------------------

export interface CorridorFit {
  /** Open counterpart listings on this route, ignoring dates. */
  total: number;
  /** How many your current date can serve. */
  fits: number;
  /** How many your date misses, purely because of the date. */
  missed: number;
  /**
   * The date that would catch the most missed ones — the last departure a
   * waiting parcel can accept, or the deadline a waiting traveller needs.
   */
  suggestedDate: string | null;
}

/** For the trip form: which waiting parcels does this departure date serve? */
export async function fitForTrip(
  fromCountry: string,
  toCountry: string,
  departDate: string,
  categories?: ParcelCategory[],
  shopping?: {acceptsShopping:boolean;shoppingReceiveBy:string}
): Promise<CorridorFit> {
  const travelerVerified = shopping?.acceptsShopping ? await fetchMyIdentityVerified() : false;
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("parcels")
    .select("needed_by,categories,purchase_mode")
    .eq("status", "open")
    .eq("from_country", fromCountry)
    .eq("to_country", toCountry)
    .gte("needed_by", today);
  if (error) throw error;

  const dates = (data ?? []).filter(r => acceptsShopping({...shopping,travelerVerified},{purchaseMode:r.purchase_mode}) && (!categories || acceptsContents(categories,r.categories))).map((r) => r.needed_by as string);
  const fits = dates.filter((d) => d >= departDate);
  const missed = dates.filter((d) => d < departDate);
  return {
    total: dates.length,
    fits: fits.length,
    missed: missed.length,
    // Leaving on or before the latest missed deadline picks up at least one
    // more; earlier still picks up more.
    suggestedDate: missed.length ? missed.sort().slice(-1)[0] : null,
  };
}

/** For the parcel form: which travellers can still get there by this deadline? */
export async function fitForParcel(
  fromCountry: string,
  toCountry: string,
  neededBy: string
): Promise<CorridorFit> {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("trips")
    .select("depart_date")
    .eq("status", "open")
    .eq("from_country", fromCountry)
    .eq("to_country", toCountry)
    .gte("depart_date", today);
  if (error) throw error;

  const dates = (data ?? []).map((r) => r.depart_date as string);
  const fits = dates.filter((d) => d <= neededBy);
  const missed = dates.filter((d) => d > neededBy);
  return {
    total: dates.length,
    fits: fits.length,
    missed: missed.length,
    // The earliest traveller you're currently excluding: move the deadline to
    // their date and they become available to you.
    suggestedDate: missed.length ? missed.sort()[0] : null,
  };
}

export interface NewParcel {
  fromCountry: string;
  fromCity: string;
  toCountry: string;
  toCity: string;
  neededBy: string;
  weightKg: number | null;
  categories: ParcelCategory[];
  description: string;
  budgetUsd: number;
  itemCount?: number | null;
  packageType?: ParcelRequest["packageType"];
  weightKind?: ParcelRequest["weightKind"];
  purchaseMode?: 'parcel' | 'online_purchase'; productUrl?: string | null;
  declaration: DeclarationDraft;
}

export async function addParcel(p: NewParcel): Promise<string> {
  const declaration = declarationSchema.parse(briefDeclaration(p.description, p.declaration));
  const parcel = { ...shoppingParcelSchema.parse({purchaseMode:p.purchaseMode ?? 'parcel',productUrl:p.productUrl ?? ''}), ...parcelSchema.parse(p), categories: p.categories, itemCount: p.itemCount ?? null, packageType: p.packageType ?? null, weightKind: p.weightKg == null ? null : p.weightKind ?? null };
  const { data, error } = await supabase.rpc("save_parcel", {
    p_parcel: parcel, p_items: declaration.items,
    p_photo_paths: declaration.photoPaths, p_attested: declaration.attested,
  });
  if (error) {
    await reportIncident("listing_post_failed", "A member could not post a parcel", {
      code: error.code,
      message: error.message,
    });
    throw error;
  }
  return data as string;
}

// ---------------------------------------------------------------------------
// Duplicate listings
// Re-posting the same route on the same date is almost always a mistake —
// the post forms ask the member to confirm before letting it through.
// ---------------------------------------------------------------------------

export async function hasDuplicateTrip(t: {
  fromCountry: string;
  toCountry: string;
  departDate: string;
}): Promise<boolean> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) return false;
  const { data, error } = await supabase
    .from("trips")
    .select("id")
    .eq("traveler_id", uid)
    .eq("status", "open")
    .eq("from_country", t.fromCountry)
    .eq("to_country", t.toCountry)
    .eq("depart_date", t.departDate)
    .limit(1);
  if (error) return false; // never block posting on a failed check
  return (data ?? []).length > 0;
}

export async function hasDuplicateParcel(p: {
  fromCountry: string;
  toCountry: string;
  neededBy: string;
}): Promise<boolean> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) return false;
  const { data, error } = await supabase
    .from("parcels")
    .select("id")
    .eq("sender_id", uid)
    .eq("status", "open")
    .eq("from_country", p.fromCountry)
    .eq("to_country", p.toCountry)
    .eq("needed_by", p.neededBy)
    .limit(1);
  if (error) return false; // never block posting on a failed check
  return (data ?? []).length > 0;
}

/** Load one of my listings for editing. */
export async function fetchTripById(id: string): Promise<Trip | null> {
  const { data, error } = await supabase
    .from("trips")
    .select(TRIP_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? mapTrip(data as unknown as TripRow) : null;
}

export async function fetchParcelById(id: string): Promise<ParcelRequest | null> {
  const { data, error } = await supabase
    .from("parcels")
    .select(PARCEL_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? mapParcel(data as unknown as ParcelRow) : null;
}

export async function updateTrip(id: string, t: NewTrip): Promise<void> {
  const { error } = await supabase
    .from("trips")
    .update({
      from_country: t.fromCountry,
      from_city: t.fromCity,
      to_country: t.toCountry,
      to_city: t.toCity,
      depart_date: t.departDate,
      space_kg: t.spaceKg,
      price_per_kg: t.pricePerKg,
      notes: t.notes || null,
      categories: t.categoriesAccepted,
    accepts_shopping: t.acceptsShopping ?? false, shopping_receive_by: t.acceptsShopping ? t.shoppingReceiveBy : null,
    })
    .eq("id", id);
  if (error) throw error;
}

/** Change only the owner's total capacity; reservations remain database-managed. */
export async function updateTripCapacity(id: string, totalKg: number): Promise<{totalKg:number;remainingKg:number}> {
  const value = tripCapacitySchema.parse(totalKg);
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new Error("Sign in to update your trip.");
  const {data,error} = await supabase.from("trips").update({space_kg:value})
    .eq("id",id).eq("traveler_id",uid).select("space_kg, remaining_kg").single();
  if(error) throw error;
  if(!data) throw new Error("Could not update this trip.");
  return {totalKg:Number(data.space_kg),remainingKg:Number(data.remaining_kg)};
}

export async function updateParcel(id: string, p: NewParcel): Promise<void> {
  const declaration = declarationSchema.parse(briefDeclaration(p.description, p.declaration));
  const parcel = { ...shoppingParcelSchema.parse({purchaseMode:p.purchaseMode ?? 'parcel',productUrl:p.productUrl ?? ''}), ...parcelSchema.parse(p), categories: p.categories, itemCount: p.itemCount ?? null, packageType: p.packageType ?? null, weightKind: p.weightKg == null ? null : p.weightKind ?? null };
  const { error } = await supabase.rpc("save_parcel", {
    p_parcel_id: id, p_parcel: parcel, p_items: declaration.items,
    p_photo_paths: declaration.photoPaths, p_attested: declaration.attested,
  });
  if (error) throw error;
}

/**
 * The caller's own open listings, with their route — a match must join a
 * trip and a parcel travelling the SAME way. (Before this returned ids
 * only, and callers grabbed the newest one, which could attach a
 * Paris->Dakar parcel to a London->Lagos trip.)
 */
export interface MyListing {
  id: string;
  fromCountry: string;
  toCountry: string;
  /** parcels: needed_by · trips: depart_date */
  date: string;
  /** parcels: weight_kg · trips: remaining_kg */
  kg: number | null;
  categories: ParcelCategory[];
  travelerVerified?: boolean;
  acceptsShopping?: boolean; shoppingReceiveBy?: string | null; purchaseMode?: 'parcel' | 'online_purchase';
}

function mapListing(
  rows: {
    id: string;
    from_country: string;
    to_country: string;
    date: string;
    kg: number | null;
    categories: string[];
    accepts_shopping?: boolean; shopping_receive_by?: string | null; purchase_mode?: 'parcel' | 'online_purchase';
  }[]
) {
  return rows.map((r) => ({
    id: r.id,
    fromCountry: r.from_country,
    toCountry: r.to_country,
    date: r.date,
    kg: r.kg == null ? null : Number(r.kg),
    categories: r.categories as ParcelCategory[],
    acceptsShopping:r.accepts_shopping ?? false, shoppingReceiveBy:r.shopping_receive_by ?? null, purchaseMode:r.purchase_mode ?? 'parcel',
  }));
}

export async function fetchMyOpenParcels(): Promise<MyListing[]> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) return [];
  const { data, error } = await supabase
    .from("parcels")
    .select("id, from_country, to_country, date:needed_by, kg:weight_kg, categories, purchase_mode")
    .eq("sender_id", uid)
    .eq("status", "open")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return mapListing(data ?? []);
}

export async function fetchMyOpenTrips(): Promise<MyListing[]> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) return [];
  const { data, error } = await supabase
    .from("trips")
    .select("id, from_country, to_country, date:depart_date, kg:remaining_kg, categories, accepts_shopping, shopping_receive_by")
    .eq("traveler_id", uid)
    .eq("status", "open")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const travelerVerified = await fetchMyIdentityVerified();
  return mapListing(data ?? []).map(trip => ({...trip, travelerVerified}));
}

// ---------------------------------------------------------------------------
// Matches — reads plus the five state-machine RPCs. Clients cannot UPDATE
// matches directly; the RPCs are the only doors.
// ---------------------------------------------------------------------------

export interface MatchDetail {
  chatClosed?: boolean;
  id: string;
  tripId: string;
  parcelId: string;
  requesterId: string;
  status: MatchStatus;
  updatedAt: string;
  createdAt?: string;
  /** The signed-in user's side of this match. */
  parcelTitle?: string;
  journey?: JourneyReport[];
  trackingReceipt?: "received" | "missing_items" | "not_received" | null;
  journeyHeld?: boolean;
  role: "traveler" | "sender";
  counterpartyId: string | null;
  counterpartyName: string;
  route: string; // e.g. "London → Lagos"
  hasCode: boolean;
  parcelWeightKg: number | null;
  remainingKg: number | null;
  tripSpaceKg?: number | null;
  requestAvailability?: "available" | "booked_elsewhere" | "unavailable" | "unknown";
  purchaseMode?: 'parcel' | 'online_purchase';
  productUrl?: string | null;
  travelerVerified?: boolean;
  canReview?: boolean;
  canReportReceipt?: boolean;
  canConfirmDelivery?: boolean;
  receiptOutcome?: "received" | "missing_items" | "not_received" | null;
}

/** Lightweight listing status, using the existing participant-only matches RLS. */
export async function fetchMyListingRequests(expectedUserId: string): Promise<ListingRequest[]> {
  const { data: auth, error: authError } = await supabase.auth.getSession();
  if (authError) throw authError;
  if (!expectedUserId || auth.session?.user.id !== expectedUserId) throw new Error("Session changed");
  const { data, error } = await supabase.from("matches")
    .select("id, trip_id, parcel_id, requester_id, status, updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(row => ({
    id: row.id, tripId: row.trip_id, parcelId: row.parcel_id,
    requesterId: row.requester_id, status: row.status as MatchStatus, updatedAt: row.updated_at,
  }));
}

export async function fetchMyMatches(): Promise<MatchDetail[]> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) return [];

  const { data, error } = await supabase
    .from("matches")
    .select(
      `id, trip_id, parcel_id, requester_id, status, created_at, updated_at, code_hash,
       trip:trips!matches_trip_id_fkey(from_city, to_city, traveler_id, space_kg, remaining_kg,
         profile:profiles!trips_traveler_id_fkey(id, full_name, id_verified)),
       parcel:parcels!matches_parcel_id_fkey(sender_id, description, weight_kg, purchase_mode, product_url,
         profile:profiles!parcels_sender_id_fkey(id, full_name))`
    )
    .order("updated_at", { ascending: false });
  if (error) throw error;

  interface MatchRow {
    id: string;
    trip_id: string;
    parcel_id: string;
    requester_id: string;
    status: string;
    created_at: string;
    updated_at: string;
    code_hash: string | null;
    trip: {
      from_city: string;
      to_city: string;
      traveler_id: string;
      remaining_kg: number;
      space_kg?: number | null;
      profile: { id: string; full_name: string; id_verified?: boolean } | null;
    } | null;
    parcel: {
      description?: string;
      sender_id: string;
      weight_kg: number | null;
      purchase_mode?: 'parcel' | 'online_purchase'; product_url?: string | null;
      profile: { id: string; full_name: string; id_verified?: boolean } | null;
    } | null;
  }

  const details = ((data ?? []) as unknown as MatchRow[]).map((row) => {
    const trip = row.trip ?? null;
    const parcel = row.parcel ?? null;
    const role: "traveler" | "sender" =
      trip?.traveler_id === uid ? "traveler" : "sender";
    const counterProfile = role === "traveler" ? parcel?.profile : trip?.profile;
    return {
      id: row.id,
      tripId: row.trip_id,
      parcelId: row.parcel_id,
      requesterId: row.requester_id,
      status: row.status as MatchStatus,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      role,
      counterpartyId: counterProfile?.id ?? null,
      counterpartyName: counterProfile?.full_name ?? "your match partner",
      route: trip ? `${trip.from_city} → ${trip.to_city}` : "Delivery",
      hasCode: !!row.code_hash,
      parcelTitle: parcel?.description,
      travelerVerified: trip?.profile?.id_verified === true,
      purchaseMode: parcel?.purchase_mode ?? 'parcel' as const, productUrl: parcel?.product_url ?? null,
      parcelWeightKg: parcel?.weight_kg == null ? null : Number(parcel.weight_kg),
      remainingKg: trip?.remaining_kg == null ? null : Number(trip.remaining_kg),
      tripSpaceKg: trip?.space_kg == null ? null : Number(trip.space_kg),
    };
  });

  // RLS hides a counterparty's listing once it closes (e.g. the parcel after
  // release), which would break reviews. The security-definer RPC still knows
  // who the other party is, and profiles are public — resolve the gaps.
  await Promise.all(
    details
      .filter((d) => !d.counterpartyId)
      .map(async (d) => {
        const { data: cid } = await supabase.rpc("match_counterparty", {
          p_match_id: d.id,
          p_uid: uid,
        });
        if (!cid) return;
        d.counterpartyId = cid as string;
        const { data: prof } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", cid)
          .maybeSingle();
        if (prof?.full_name) d.counterpartyName = prof.full_name;
      })
  );

  const { data: feedback, error: feedbackError } = await supabase.rpc("my_delivery_feedback");
  if (feedbackError) throw feedbackError;
  const states = new Map<string, {
    can_review: boolean;
    can_report_receipt: boolean;
    can_confirm_delivery: boolean;
    outcome: MatchDetail["receiptOutcome"];
    parcel_weight_kg?: number | string | null;
    remaining_kg?: number | string | null;
    request_availability?: MatchDetail["requestAvailability"] | null;
  }>(
    (Array.isArray(feedback) ? feedback : []).map((f) => [f.match_id, f])
  );
  const {data:shopping,error:shoppingError}=await supabase.from('shopping_orders').select('match_id,product_url');
  if(shoppingError) throw shoppingError;
  const shoppingProducts=new Map((shopping??[]).map(o=>[o.match_id,o.product_url]));
  // Participant-scoped identity status still works when a trip is hidden or closed.
  await Promise.all(details.filter(d => d.purchaseMode === 'online_purchase' || shoppingProducts.has(d.id)).map(async d => {
    const { data: report, error } = await supabase.rpc('my_delivery_report', { p_match: d.id });
    if (error) throw error;
    d.travelerVerified = (d.role === 'traveler' ? report?.my_verified : report?.partner_verified) === true;
  }));
  const { data: trackingRows, error: journeyError } = await supabase.rpc('my_parcel_tracking');
  if (journeyError) throw journeyError;
  const { data: closedRows, error: closedError } = await supabase.rpc('my_closed_conversations');
  if (closedError) throw closedError;
  const closedChats = new Set<string>(Array.isArray(closedRows) ? closedRows : []);
  type TrackingContext = { match_id:string;title:string;route:string;role:MatchDetail['role'];partner_id:string;partner_name:string;traveler_verified:boolean;receipt:MatchDetail['trackingReceipt'];held:boolean;journey:JourneyReport[] };
  const tracking = new Map<string,TrackingContext>((Array.isArray(trackingRows)?trackingRows:[]).map((r:TrackingContext)=>[r.match_id,r]));
  return details.map((d) => {
    const state = states.get(d.id);
    const context = tracking.get(d.id);
    if(shoppingProducts.has(d.id)){d.purchaseMode='online_purchase';d.productUrl=shoppingProducts.get(d.id)??d.productUrl;}
    // A hidden listing is different from an unknown weight. Use the
    // participant-scoped context, including an explicitly unset weight.
    return {
      ...d,
      chatClosed: closedChats.has(d.id),
      journey: context?.journey ?? [],
      trackingReceipt: context?.receipt ?? null,
      journeyHeld: context?.held ?? false,
      parcelTitle: context?.title ?? d.parcelTitle,
      route: context?.route ?? d.route,
      role: context?.role ?? d.role,
      counterpartyId: context?.partner_id ?? d.counterpartyId,
      counterpartyName: context?.partner_name ?? d.counterpartyName,
      travelerVerified: context?.traveler_verified ?? d.travelerVerified,
      parcelWeightKg: state && "parcel_weight_kg" in state
        ? state.parcel_weight_kg == null ? null : Number(state.parcel_weight_kg)
        : d.parcelWeightKg,
      remainingKg: state && "remaining_kg" in state
        ? state.remaining_kg == null ? null : Number(state.remaining_kg)
        : d.remainingKg,
      requestAvailability: state?.request_availability ?? "unknown",
      canReview: state?.can_review ?? d.status === "released",
      canReportReceipt: state?.can_report_receipt ?? false,
      canConfirmDelivery: state?.can_confirm_delivery ?? false,
      receiptOutcome: state?.outcome ?? null,
    };
  });
}

interface InspectionAttention {
  hasDeclaration: boolean;
  mine: boolean;
  both: boolean;
  refused: boolean;
}

/** Count a delivery only when this member has a next step, not while waiting. */
export function needsMyAction(m: MatchDetail, myUserId: string, inspection?: InspectionAttention): boolean {
  const isTraveler = m.role === "traveler";
  if (m.receiptOutcome) return false;
  switch (m.status) {
    case "requested":
      return m.requesterId !== myUserId && m.requestAvailability !== "booked_elsewhere" && m.requestAvailability !== "unavailable";
    case "accepted":
      return true;
    case "escrow_paid":
      if (!inspection || inspection.refused) return false;
      if (!inspection.hasDeclaration) return !isTraveler;
      // Both people do their own check. Once mine is recorded, only the
      // traveller has another action, and only after both checks are done.
      return !inspection.mine || (isTraveler && inspection.both);
    case "picked_up":
    case "in_transit":
      return isTraveler;
    case "delivered":
      return !isTraveler || m.hasCode;
    default:
      return false;
  }
}

export interface Attention {
  /** Deliveries needing my action, separate from unread chat messages. */
  total: number;
  /** Pending requests received, keyed by my own listing. */
  byTrip: Record<string, number>;
  byParcel: Record<string, number>;
}

export async function fetchAttention(): Promise<Attention> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  const out: Attention = { total: 0, byTrip: {}, byParcel: {} };
  if (!uid) return out;

  // Let failures reach the caller; a failed read must not clear real alerts.
  const matches = await fetchMyMatches();
  const checking = matches.filter((m) => m.status === "escrow_paid");
  const safety = new Map<string, InspectionAttention>();
  if (checking.length > 0) {
    const matchIds = checking.map((m) => m.id);
    const parcelIds = [...new Set(checking.map((m) => m.parcelId))];
    const [declarations, inspections, refusals] = await Promise.all([
      supabase.from("parcel_declarations").select("parcel_id, version").in("parcel_id", parcelIds),
      supabase.from("match_inspections").select("match_id, user_id, role, declaration_version").in("match_id", matchIds),
      supabase.from("match_safety_refusals").select("match_id").in("match_id", matchIds),
    ]);
    if (declarations.error) throw declarations.error;
    if (inspections.error) throw inspections.error;
    if (refusals.error) throw refusals.error;
    const versions = new Map<string, number>();
    for (const declaration of declarations.data ?? []) {
      versions.set(declaration.parcel_id, Math.max(versions.get(declaration.parcel_id) ?? 0, declaration.version));
    }
    const refused = new Set((refusals.data ?? []).map((row) => row.match_id));
    for (const match of checking) {
      const version = versions.get(match.parcelId);
      const current = (inspections.data ?? []).filter((row) => row.match_id === match.id && row.declaration_version === version);
      safety.set(match.id, {
        hasDeclaration: version != null,
        mine: current.some((row) => row.user_id === uid),
        both: current.some((row) => row.role === "sender") && current.some((row) => row.role === "traveler"),
        refused: refused.has(match.id),
      });
    }
  }
  for (const m of matches) {
    if (needsMyAction(m, uid, safety.get(m.id))) out.total += 1;
    if (m.status === "requested" && needsMyAction(m, uid)) {
      if (m.role === "traveler") {
        out.byTrip[m.tripId] = (out.byTrip[m.tripId] ?? 0) + 1;
      } else {
        out.byParcel[m.parcelId] = (out.byParcel[m.parcelId] ?? 0) + 1;
      }
    }
  }
  return out;
}

/** Insert a match request. Returns "exists" when this pair is already matched. */
// ---------------------------------------------------------------------------
// INCIDENTS
// When a member's action fails, the toast tells them and this tells us. Best
// effort by design: a failure to report a failure must never become a second
// error in the member's face.
// ---------------------------------------------------------------------------

export async function reportIncident(
  kind: string,
  summary: string,
  detail?: unknown
): Promise<void> {
  try {
    const { data: auth } = await supabase.auth.getSession();
    const uid = auth.session?.user.id;
    if (!uid) return; // the insert policy requires a signed-in owner
    await supabase.from("incidents").insert({
      kind,
      severity: "normal",
      source: "client",
      summary: summary.slice(0, 300),
      detail: detail ? JSON.parse(JSON.stringify(detail)) : null,
      user_id: uid,
    });
  } catch {
    // Deliberately silent.
  }
}

/** Runs an action, reports it if it throws, and rethrows for the caller's UI. */
async function watched<T>(
  kind: string,
  summary: string,
  fn: () => Promise<T>,
  detail?: Record<string, unknown>
): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const err = e as { message?: string; code?: string };
    await reportIncident(kind, summary, {
      ...detail,
      code: err?.code,
      message: err?.message,
    });
    throw e;
  }
}

export async function requestMatch(
  tripId: string,
  parcelId: string
): Promise<"created" | "exists"> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new Error("Not signed in");
  return watched(
    "match_request_failed",
    "A member could not send a match request",
    async () => {
      const { error } = await supabase.from("matches").insert({
        trip_id: tripId,
        parcel_id: parcelId,
        requester_id: uid,
      });
      if (error) {
        if (error.code === "23505") return "exists"; // unique (trip_id, parcel_id)
        throw error;
      }
      return "created";
    },
    { tripId, parcelId }
  );
}

export async function respondMatch(matchId: string, accept: boolean): Promise<void> {
  return watched(
    "match_respond_failed",
    `A member could not ${accept ? "accept" : "decline"} a request`,
    async () => {
      const { error } = await supabase.rpc("respond_match", {
        p_match_id: matchId,
        p_accept: accept,
      });
      if (error) throw error;
    },
    { matchId, accept }
  );
}

export async function advanceMatch(matchId: string): Promise<void> {
  const { error } = await supabase.rpc("advance_match", { p_match_id: matchId });
  if (error) throw error;
}

export async function acceptMatchWithCapacity(matchId: string, totalKg: number): Promise<void> {
  const value = tripCapacitySchema.parse(totalKg);
  const {error} = await supabase.rpc("accept_match_with_capacity", {p_match_id:matchId,p_total_kg:value});
  if(error) throw error;
}

/**
 * Traveller shortcut: jump from any post-acceptance stage straight to
 * 'delivered'. Real handovers often outrun the status ladder; the receiver's
 * code remains the only way to actually complete.
 */
export async function deliverNow(matchId: string): Promise<void> {
  const { error } = await supabase.rpc("deliver_now", { p_match_id: matchId });
  if (error) throw error;
}

/**
 * Sender-side release: skip the code ritual when the sender has confirmation
 * from the recipient by other means (call, WhatsApp, they live together).
 * Available only after the traveller records arrival; recorded as released_via='sender'
 * so the audit trail distinguishes it from a code-confirmed release.
 */
export async function senderConfirmDelivery(matchId: string): Promise<void> {
  const { error } = await supabase.rpc("sender_confirm_delivery", {
    p_match_id: matchId,
  });
  if (error) throw error;
}

/**
 * Opt-in WhatsApp contact. The number lives in an owner-only table (profiles
 * are public; a phone number must never be); the matched counterparty reads
 * it through the match_contact RPC, which only answers after acceptance.
 */
export async function fetchMyWhatsapp(): Promise<string | null> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) return null;
  const { data } = await supabase
    .from("contact_details")
    .select("whatsapp_e164")
    .eq("user_id", uid)
    .maybeSingle();
  return data?.whatsapp_e164 ?? null;
}

export async function saveMyWhatsapp(number: string | null): Promise<void> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new Error("Not signed in");
  if (number === null) {
    const { error } = await supabase.from("contact_details").delete().eq("user_id", uid);
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from("contact_details")
    .upsert({ user_id: uid, whatsapp_e164: number });
  if (error) throw error;
}

/** The counterparty's WhatsApp number — null unless they opted in AND the match is accepted. */
export async function fetchMatchWhatsapp(matchId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("match_contact", { p_match_id: matchId });
  if (error) return null;
  return (data as string | null) ?? null;
}

export async function cancelMatch(matchId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_match", { p_match_id: matchId });
  if (error) throw error;
}

export async function cancelBooking(matchId: string, reason: import('./conversationActions').CancellationReason, collectionMistake = false): Promise<void> {
  const { error } = await supabase.rpc('cancel_booking', { p_match: matchId, p_reason: reason, p_collection_mistake: collectionMistake });
  if (error) throw error;
}

export async function setConversationClosed(matchId: string, closed: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_conversation_closed', { p_match: matchId, p_closed: closed });
  if (error) throw error;
}

/** Sender only. Returns the plaintext code exactly once — relay it to the receiver. */
export async function generateDeliveryCode(matchId: string): Promise<string> {
  const { data, error } = await supabase.rpc("generate_delivery_code", {
    p_match_id: matchId,
  });
  if (error) throw error;
  return data as string;
}

/** Traveller only. False means wrong code (5 wrong tries locks for 15 min). */
export async function confirmDelivery(matchId: string, code: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("confirm_delivery", {
    p_match_id: matchId,
    p_code: code,
  });
  if (error) throw error;
  return data as boolean;
}

// ---------------------------------------------------------------------------
// Transit updates
// ---------------------------------------------------------------------------

export async function fetchTransitUpdates(matchId: string): Promise<TransitUpdate[]> {
  const { data, error } = await supabase
    .from("transit_updates")
    .select("id, match_id, note, created_at")
    .eq("match_id", matchId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    matchId: r.match_id,
    note: r.note,
    createdAt: r.created_at,
  }));
}

export async function addTransitUpdate(matchId: string, note: string): Promise<void> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new Error("Not signed in");
  const { error } = await supabase.from("transit_updates").insert({
    match_id: matchId,
    author_id: uid,
    note,
  });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Messages — match-scoped chat. RLS: only the two parties can read, only
// active members can send, and the log is immutable.
// ---------------------------------------------------------------------------

export async function fetchMessages(matchId: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from("messages")
    .select(
      "id, match_id, sender_id, body, created_at, sender:profiles!messages_sender_id_fkey(full_name)"
    )
    .eq("match_id", matchId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  interface MessageRow {
    id: string;
    match_id: string;
    sender_id: string;
    body: string;
    created_at: string;
    sender: { full_name: string } | null;
  }
  return ((data ?? []) as unknown as MessageRow[]).map((r) => ({
    id: r.id,
    matchId: r.match_id,
    senderId: r.sender_id,
    senderName: r.sender?.full_name ?? "Member",
    body: r.body,
    createdAt: r.created_at,
  }));
}

export async function sendMessage(matchId: string, body: string): Promise<void> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new Error("Not signed in");
  const { error } = await supabase.from("messages").insert({
    match_id: matchId,
    sender_id: uid,
    body,
  });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Reviews — two-way, immutable, only at status 'released' (RLS-enforced)
// ---------------------------------------------------------------------------

const REVIEW_SELECT =
  "id, match_id, author_id, rating, comment, created_at, author:profiles!reviews_author_id_fkey(full_name)";

interface ReviewRow {
  id: string;
  match_id: string;
  author_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  author: { full_name: string } | null;
}

function mapReview(r: ReviewRow): Review {
  return {
    id: r.id,
    matchId: r.match_id,
    authorId: r.author_id,
    authorName: r.author?.full_name ?? "Member",
    rating: r.rating,
    comment: r.comment ?? "",
    createdAt: r.created_at,
  };
}

export async function fetchReviewsForMatches(matchIds: string[]): Promise<Review[]> {
  if (matchIds.length === 0) return [];
  const { data, error } = await supabase
    .from("reviews")
    .select(REVIEW_SELECT)
    .in("match_id", matchIds)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as unknown as ReviewRow[]).map(mapReview);
}

export async function fetchMatchReviews(matchId: string): Promise<Review[]> {
  const { data, error } = await supabase
    .from("reviews")
    .select(REVIEW_SELECT)
    .eq("match_id", matchId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as unknown as ReviewRow[]).map(mapReview);
}

export async function addReview(
  matchId: string,
  subjectId: string,
  rating: number,
  comment: string
): Promise<Review> {
  const parsed = reviewSchema.parse({ rating, comment });
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new Error("Not signed in");
  const { data, error } = await supabase.from("reviews").insert({
    match_id: matchId,
    author_id: uid,
    subject_id: subjectId,
    rating: parsed.rating,
    comment: parsed.comment || null,
  }).select(REVIEW_SELECT).single();
  // Another tab may already have submitted it. Show the saved review without
  // replacing it or making the user repeatedly retry an immutable review.
  if (error?.code === "23505") {
    const existing = (await fetchMatchReviews(matchId)).find((r) => r.authorId === uid);
    if (existing) return existing;
  }
  if (error) throw error;
  return mapReview(data as unknown as ReviewRow);
}

// ---------------------------------------------------------------------------
// Person profiles — public data only (profiles, open listings, reviews),
// so signed-out visitors can browse them. Keyed by name slug, matching the
// links already emitted by TripCard/ParcelCard.
// ---------------------------------------------------------------------------

export interface PersonProfile {
  slug: string;
  name: string;
  verified: boolean;
  rating: number | null;
  deliveries: number;
  upcomingTrips: Trip[];
  openParcels: ParcelRequest[];
  reviews: Review[];
  joinedAt: string;
}

export async function fetchPersonProfile(slug: string): Promise<PersonProfile | null> {
  const [trips, parcels] = await Promise.all([fetchTrips(), fetchParcels()]);
  const theirTrips = trips.filter((t) => personSlug(t.travelerName) === slug);
  const theirParcels = parcels.filter((p) => personSlug(p.senderName) === slug);
  if (theirTrips.length === 0 && theirParcels.length === 0) return null;

  const profileId = theirTrips[0]?.travelerId ?? theirParcels[0]!.senderId;

  const [{ data: profile }, { data: reviewRows }] = await Promise.all([
    supabase
      .from("profiles")
      .select(`${PROFILE_COLS}, created_at`)
      .eq("id", profileId)
      .maybeSingle(),
    supabase
      .from("reviews")
      .select(REVIEW_SELECT)
      .eq("subject_id", profileId)
      .order("created_at", { ascending: false }),
  ]);

  const newestTrip = theirTrips[0] ?? null;
  return {
    slug,
    name: profile?.full_name ?? newestTrip?.travelerName ?? theirParcels[0]!.senderName,
    verified: profile?.id_verified ?? false,
    rating: profile?.rating == null ? null : Number(profile.rating),
    deliveries: profile?.deliveries_completed ?? 0,
    upcomingTrips: theirTrips,
    openParcels: theirParcels,
    reviews: ((reviewRows ?? []) as unknown as ReviewRow[]).map(mapReview),
    joinedAt: profile?.created_at ?? new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Verification — Didit hosted KYC. submitVerification stores the phone,
// asks the didit-session edge function to open a hosted session, and returns
// the URL to redirect to. The didit-webhook function resolves the row and
// flips profiles.id_verified when Didit approves. Images never touch our
// storage — the whole capture happens on Didit's side.
// ---------------------------------------------------------------------------

// 'in_review' = Didit's automatic checks raised something a person has to
// settle. Neither a pass nor a fail, and it can outlast the "minutes" the
// automatic path takes — so the page treats it as its own state.
export type VerificationStatus =
  | "unverified"
  | "pending"
  | "in_review"
  | "verified"
  | "rejected";

export interface VerificationState {
  status: VerificationStatus;
  idType: string;
  submittedAt: string | null;
  /** Only set when rejected. 'duplicate_account' has its own screen. */
  declineReason: string | null;
}

/** One session waiting on a human, as the review queue shows it. */
export interface ReviewItem {
  id: string;
  sessionId: string | null;
  idType: string;
  submittedAt: string;
  name: string;
  memberSince: string | null;
  alreadyVerified: boolean;
  /** Didit's own words for what it couldn't settle. */
  warnings: string[];
}

export async function fetchVerification(): Promise<VerificationState> {
  const empty: VerificationState = {
    status: "unverified",
    idType: "",
    submittedAt: null,
    declineReason: null,
  };

  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) return empty;

  const { data, error } = await supabase
    .from("verifications")
    .select("id_type, status, created_at, decline_reason")
    .eq("user_id", uid)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return empty;
  return {
    status: data.status as VerificationStatus,
    idType: data.id_type,
    submittedAt: data.created_at,
    declineReason: data.decline_reason ?? null,
  };
}

/** True if the signed-in user may work the review queue. */
export async function isAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_admin");
  if (error) return false;
  return data === true;
}

export async function fetchReviewQueue(): Promise<ReviewItem[]> {
  const { data, error } = await supabase.functions.invoke("verification-review", {
    body: { action: "list" },
  });
  if (error) throw error;
  return ((data as { items?: ReviewItem[] })?.items ?? []).map((i) => ({
    ...i,
    warnings: i.warnings ?? [],
  }));
}

/** Returns whether Didit accepted the mirrored decision, so the UI can say so. */
export async function decideVerification(
  id: string,
  decision: "approve" | "decline",
  note: string
): Promise<{ mirroredToDidit: boolean; detail?: string }> {
  const { data, error } = await supabase.functions.invoke("verification-review", {
    body: { action: "decide", id, decision, note },
  });
  if (error) {
    const response = (error as { context?: Response }).context;
    const body = response instanceof Response ? await response.json().catch(() => null) : null;
    throw new Error(body?.error ?? "Could not record the decision. Please refresh.");
  }
  const res = data as { mirroredToDidit?: boolean; detail?: string; error?: string };
  if (res?.error) throw new Error(res.error);
  return { mirroredToDidit: !!res?.mirroredToDidit, detail: res?.detail };
}

/** Returns the Didit hosted-flow URL to redirect the user to. */
export async function submitVerification(
  phone: string,
  idType: string
): Promise<string> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new Error("Not signed in");

  const { error: cErr } = await supabase
    .from("private_contacts")
    .upsert({ user_id: uid, phone });
  if (cErr) throw cErr;

  const { data, error } = await supabase.functions.invoke("didit-session", {
    body: { id_type: idType },
  });
  if (error) throw error;
  const url = (data as { url?: string })?.url;
  if (!url) throw new Error("No verification URL returned");
  return url;
}

export type OwnedListing = {kind:'trip'|'parcel'; id:string; status:string; date:string; confirmedAt:string|null; title:string; trip?:Trip; parcel?:ParcelRequest};
export async function fetchMyListings(): Promise<OwnedListing[]> {
 const {data:auth}=await supabase.auth.getSession(); const uid=auth.session?.user.id;
 if(!uid) return [];
 const [trips,parcels]=await Promise.all([
  supabase.from('trips').select(TRIP_SELECT).eq('traveler_id',uid).order('created_at',{ascending:false}),
  supabase.from('parcels').select(PARCEL_SELECT).eq('sender_id',uid).order('created_at',{ascending:false})
 ]);
 if(trips.error) throw trips.error; if(parcels.error) throw parcels.error;
 return [
  ...(trips.data??[]).map((r:unknown)=>{const row=r as TripRow & {status:string;availability_confirmed_at:string|null};const trip=mapTrip(row);return {kind:'trip' as const,id:trip.id,status:row.status,date:trip.departDate,confirmedAt:row.availability_confirmed_at,title:`${trip.fromCity} → ${trip.toCity}`,trip};}),
  ...(parcels.data??[]).map((r:unknown)=>{const row=r as ParcelRow & {status:string;availability_confirmed_at:string|null};const parcel=mapParcel(row);return {kind:'parcel' as const,id:parcel.id,status:row.status,date:parcel.neededBy,confirmedAt:row.availability_confirmed_at,title:`${parcel.fromCity} → ${parcel.toCity}`,parcel};})
 ];
}

/** A traveller report does not override inspection or receiver-confirmation guards. */
export async function reportParcelJourney(matchId: string, stage: JourneyStage): Promise<void> {
  const { error } = await supabase.rpc('report_parcel_journey', { p_match: matchId, p_stage: stage });
  if (error) throw error;
}
