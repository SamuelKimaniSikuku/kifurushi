import { z } from 'zod';
import type { MatchStatus } from './types';
export const purchaseModes = ['parcel', 'online_purchase'] as const;
export type PurchaseMode = typeof purchaseModes[number];
export function safeProductUrl(value: string): boolean {
 try { const u=new URL(value); return ['https:','http:'].includes(u.protocol) && !!u.hostname && !u.username && !u.password && !/\s/.test(value); } catch { return false; }
}
export const shoppingParcelSchema=z.discriminatedUnion('purchaseMode',[
 z.object({purchaseMode:z.literal('parcel'),productUrl:z.literal('')}),
 z.object({purchaseMode:z.literal('online_purchase'),productUrl:z.string().trim().max(2000).refine(safeProductUrl)}),
]);
export const shoppingTripSchema=z.object({acceptsShopping:z.boolean(),shoppingReceiveBy:z.string(),departDate:z.string()}).refine(v=>!v.acceptsShopping || (/^\d{4}-\d{2}-\d{2}$/.test(v.shoppingReceiveBy) && v.shoppingReceiveBy>=new Date().toISOString().slice(0,10) && v.shoppingReceiveBy<v.departDate),{path:['shoppingReceiveBy']});
export function acceptsShopping(trip:{acceptsShopping?:boolean;shoppingReceiveBy?:string|null;travelerVerified?:boolean},parcel:{purchaseMode?:PurchaseMode},today=new Date().toISOString().slice(0,10)) {
 return parcel.purchaseMode!=='online_purchase' || (trip.travelerVerified===true && trip.acceptsShopping===true && !!trip.shoppingReceiveBy && trip.shoppingReceiveBy>=today);
}
export interface ShoppingOrder {
 match_id:string; product_url:string; receive_by:string; receiving_address:string|null; tracking_reference:string|null;
 expected_date:string|null; ordered_at:string|null; received_at:string|null; received_weight_kg:number|null; photo_paths:string[]; updated_at:string;
}
export function shoppingStage(order:ShoppingOrder|null,status:MatchStatus) {
 if(status==='released')return 'delivered';
 if(['picked_up','in_transit','delivered'].includes(status))return 'onWay';
 if(order?.received_at)return 'received';
 if(order?.ordered_at)return 'awaitingOrder';
 if(order?.receiving_address)return 'readyToOrder';
 return 'awaitingAddress';
}

export const SHOPPING_VERIFICATION_ERROR = 'Online purchases require an identity-verified traveller.';
export function isShoppingVerificationError(error: unknown): boolean {
 return !!error && typeof error === 'object' && 'message' in error && String(error.message).includes(SHOPPING_VERIFICATION_ERROR);
}
