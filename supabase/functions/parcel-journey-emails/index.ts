import { createClient } from 'npm:@supabase/supabase-js@2';
import { sendTrackedEmail, escapeHtml } from '../_shared/notifications.ts';
import { parcelJourneyEmail, type JourneyEmail } from '../_shared/parcel-journey-email.ts';
import { sendDeliveryReviewEmails } from '../_shared/delivery-review-emails.ts';

// Invoked every minute by the private queue dispatcher. Never accepts an email
// address, recipient, match or stage from the caller. The database supplies them.
Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('Method not allowed', {status:405});
  const expected = Deno.env.get('DELIVERY_HOOK_SECRET') ?? '';
  const supplied = req.headers.get('x-hook-secret') ?? '';
  let diff = expected.length ^ supplied.length;
  for (let i=0; i<expected.length; i++) diff |= expected.charCodeAt(i) ^ (supplied.charCodeAt(i) || 0);
  if (!expected || diff !== 0) return new Response('Forbidden', {status:403});
  if (!Deno.env.get('RESEND_API_KEY')) return new Response('Email service not configured', {status:503});

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  try {
    const {data, error} = await admin.rpc('claim_parcel_journey_emails');
    if (error) throw error;
    let sent = 0, failed = 0;
    for (const row of (data ?? []) as JourneyEmail[]) {
      const email = parcelJourneyEmail(row, escapeHtml);
      const delivered = await sendTrackedEmail(admin, {
        key: `journey/${row.match_id}/${row.stage}/${row.recipient_id}`,
        recipientId: row.recipient_id, matchId: row.match_id,
        kind: `journey_${row.stage}`, to: row.recipient_email, ...email,
      });
      const {error: finishError} = await admin.rpc('finish_parcel_journey_email', {
        p_id: row.id, p_lease: row.lease, p_sent: delivered,
      });
      if (finishError) throw finishError;
      if (delivered) sent++; else failed++;
      // Respect the email provider's rate limit when several parcels update together.
      await new Promise(resolve => setTimeout(resolve, 600));
    }
    const reviews = await sendDeliveryReviewEmails(admin);
    return Response.json({ok:true, sent, failed, reviews});
  } catch {
    // The durable queue retries a failed or interrupted invocation after its lease.
    console.error('Parcel journey email processing failed; queued items remain retryable.');
    return new Response('Processing failed; updates will retry', {status:503});
  }
});
