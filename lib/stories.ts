import { z } from 'zod';
import type { Lang } from './i18n';
import { publicCopy } from './locales/publicPages';

const storySchema = z.object({
 name:z.string().trim().max(50), role:z.enum(['sender','traveller']),
 route:z.string().trim().min(3).max(100), story:z.string().trim().min(20).max(1200), consent:z.literal(true),
});
export type StoryInput = {name:string;role:string;route:string;story:string;consent:boolean};
export function canShareDeliveryStory(match:{status:string;receiptOutcome?:string|null}) {
 return match.status==='released' && (!match.receiptOutcome || match.receiptOutcome==='received');
}
/** Local draft only. The visitor reviews and sends it using their email app. */
export function storyDraft(input:StoryInput,lang:Lang) {
 const parsed=storySchema.safeParse(input);if(!parsed.success)return null;
 const {name,role,route,story}=parsed.data,s=publicCopy[lang];
 const body=[s.subject,`${s.name}: ${name||s.anonymous}`,`${s.role}: ${s[role]}`,`${s.route}: ${route}`,'',story,'',`${s.consentLabel}: ${s.consent}`].join('\n');
 return {body,href:`mailto:hello@kifurushiapp.com?subject=${encodeURIComponent(s.subject)}&body=${encodeURIComponent(body)}`};
}
