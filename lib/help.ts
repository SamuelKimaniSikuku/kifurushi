export const guideIds = ['account', 'parcel', 'trip'] as const;
export type GuideId = typeof guideIds[number];
export function readGuide(value: string | null): GuideId | null {
 return guideIds.includes(value as GuideId) ? value as GuideId : null;
}
export function guideHref(guide?: GuideId | null) { return `/get-started${guide ? `?guide=${guide}` : ''}`; }
export const guideActions: Record<GuideId, string> = {account:'/auth', parcel:'/post/parcel', trip:'/post/trip'};
export function supportHref(lang: string) {
 const greeting = lang === 'fr' ? 'Bonjour Kifurushi ! J’ai une question :' : lang === 'sw' ? 'Habari Kifurushi! Nina swali:' : 'Hello Kifurushi! I have a question:';
 return `https://wa.me/33623887995?text=${encodeURIComponent(greeting)}`;
}
