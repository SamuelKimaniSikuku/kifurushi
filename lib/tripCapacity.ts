/** Minimum total capacity in stored 100 g increments, preserving all reservations. */
export function capacityForAcceptance(total: number | null | undefined, remaining: number | null, weight: number | null): number | null {
 if(total == null || remaining == null || weight == null || ![total,remaining,weight].every(Number.isFinite) || total < .5 || remaining > total || weight <= 0) return null;
 const required = Math.max(total, Math.ceil((total-remaining+weight)*10-1e-8)/10);
 return required <= 46 ? required : null;
}
