import type {SupabaseClient} from 'npm:@supabase/supabase-js@2';
import {sendTrackedEmail} from './notifications.ts';
import {platformReviewEmail} from './platform-review-copy.ts';
type Candidate={recipient_id:string;match_id:string;lang:string};
export async function sendPlatformReviewFollowups(admin:SupabaseClient,notified:Set<string>,dryRun:boolean){
 const {data,error}=await admin.rpc('platform_review_followup_candidates');
 if(error)throw error;
 let sent=0;const planned:Record<string,number>={};
 for(const row of (data??[]) as Candidate[]){
  if(notified.has(row.recipient_id))continue;
  const {data:fresh,error:readError}=await admin.rpc('platform_review_followup_candidates',{p_user_id:row.recipient_id});
  if(readError)throw readError;
  const current=(fresh as Candidate[]|null)?.find(c=>c.recipient_id===row.recipient_id);
  if(!current)continue;
  const {data:user,error:userError}=await admin.auth.admin.getUserById(current.recipient_id);
  if(userError)throw userError;
  const email=user?.user?.email;if(!email||/\+test/i.test(email))continue;
  const {subject,html}=platformReviewEmail(current.lang);
  const ok=dryRun||await sendTrackedEmail(admin,{
   key:`platform-review-reminder/${current.recipient_id}`,recipientId:current.recipient_id,
   matchId:current.match_id,kind:'platform_review',reminder:true,to:email,subject,html,
  });
  if(ok){notified.add(current.recipient_id);planned.platform_review=(planned.platform_review??0)+1;if(!dryRun)sent++;}
 }
 return {sent,planned};
}
