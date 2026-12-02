/** Matching opt-in; regular parcels retain their existing eligibility. */
export function acceptsOnlinePurchase(trip:{accepts_shopping?:boolean;shopping_receive_by?:string|null;profile?:{id_verified?:boolean}|{id_verified?:boolean}[]|null},parcel:{purchase_mode?:string},today:string):boolean {
 const profile=Array.isArray(trip.profile)?trip.profile[0]:trip.profile;
 return parcel.purchase_mode!=='online_purchase' || (profile?.id_verified===true && trip.accepts_shopping===true && !!trip.shopping_receive_by && trip.shopping_receive_by>=today);
}
