/** Matching opt-in; regular parcels retain their existing eligibility. */
export function acceptsOnlinePurchase(trip:{accepts_shopping?:boolean;shopping_receive_by?:string|null},parcel:{purchase_mode?:string},today:string):boolean {
 return parcel.purchase_mode!=='online_purchase' || (trip.accepts_shopping===true && !!trip.shopping_receive_by && trip.shopping_receive_by>=today);
}
