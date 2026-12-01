export type ParcelCategory =
  | "documents"
  | "certificates"
  | "clothing"
  | "electronics"
  | "food"
  | "medicine"
  | "gifts"
  | "books"
  | "cosmetics"
  | "baby"
  | "shoes"
  | "other";

export type MatchStatus =
  | "requested"
  | "accepted"
  | "declined"
  | "escrow_paid"
  | "picked_up"
  | "in_transit"
  | "delivered"
  | "released"
  | "cancelled"
  | "disputed";

export interface Trip {
  id: string;
  travelerId: string;
  travelerName: string;
  travelerVerified: boolean;
  travelerRating: number | null; // null until a review is received
  tripsCompleted: number;
  fromCountry: string; // ISO code
  fromCity: string;
  toCountry: string;
  toCity: string;
  departDate: string; // ISO date
  spaceKg: number;
  bookedKg: number;
  remainingKg: number;
  pricePerKg: number; // USD
  notes: string;
  categoriesAccepted: ParcelCategory[];
  acceptsShopping?: boolean;
  shoppingReceiveBy?: string | null;
  createdAt: string;
}

export interface ParcelRequest {
  id: string;
  senderId: string;
  senderName: string;
  senderVerified: boolean;
  senderRating: number | null;
  fromCountry: string;
  fromCity: string;
  toCountry: string;
  toCity: string;
  neededBy: string; // ISO date
  weightKg: number | null; // null until the sender and traveller agree
  categories: ParcelCategory[];
  itemCount?: number | null;
  packageType?: "envelope" | "bag" | "small_box" | "large_box" | "suitcase" | "not_sure" | null;
  weightKind?: "measured" | "estimated" | null;
  description: string;
  purchaseMode?: 'parcel' | 'online_purchase';
  productUrl?: string | null;
  budgetUsd: number;
  createdAt: string;
}

export interface Match {
  id: string;
  tripId: string;
  parcelId: string;
  status: MatchStatus;
  updatedAt: string;
}

export interface TransitUpdate {
  id: string;
  matchId: string;
  note: string;
  createdAt: string;
}

export interface Message {
  id: string;
  matchId: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface Review {
  id: string;
  matchId: string;
  authorId: string;
  authorName: string;
  rating: number; // 1–5
  comment: string;
  createdAt: string;
}

export const CATEGORY_LABELS: Record<ParcelCategory, string> = {
  certificates: "📜 Certificates",
  documents: "📄 Documents",
  clothing: "👕 Clothing",
  electronics: "📱 Electronics",
  food: "🥫 Packaged food",
  medicine: "💊 Medicine (sealed)",
  gifts: "🎁 Gifts",
  books: "📚 Books",
  cosmetics: "💄 Cosmetics & hair",
  baby: "🍼 Baby items",
  shoes: "👟 Shoes & bags",
  other: "📦 Other",
};

export const STATUS_LABELS: Record<MatchStatus, string> = {
  requested: "Requested",
  accepted: "Accepted",
  declined: "Declined",
  escrow_paid: "Terms agreed",
  picked_up: "Sealed & picked up",
  in_transit: "In transit",
  delivered: "Delivered",
  released: "Completed",
  cancelled: "Cancelled",
  disputed: "Disputed",
};

// The happy path shown on the progress bar. Terminal negatives
// (declined/cancelled/disputed) sit outside it.
export const STATUS_ORDER: MatchStatus[] = [
  "requested",
  "accepted",
  "escrow_paid",
  "picked_up",
  "in_transit",
  "delivered",
  "released",
];
