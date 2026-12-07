import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { sendTrackedEmail, escapeHtml } from './notifications.ts';

export type DeliveryReviewInvite = {
  match_id: string; recipient_id: string; recipient_email: string;
  subject_name: string; subject_role: 'sender' | 'traveller'; route: string; lang: string;
};

const COPY = {
  en: {
    subject: 'Delivery confirmed — review your experience',
    heading: 'How did your delivery go?',
    roles: { sender: 'your parcel sender', traveller: 'your traveller' },
    body: (name: string, role: string) => `Delivery is confirmed. How was your experience with ${name}, ${role}?`,
    help: 'Choose 1–5 stars and add a comment if you wish. Your honest review helps other members decide who to send or carry with.',
    cta: 'Leave a review', footer: 'This review is about the other person on your delivery. It is optional.',
  },
  fr: {
    subject: 'Livraison confirmée — partagez votre expérience',
    heading: 'Comment s’est passée votre livraison ?',
    roles: { sender: 'la personne qui a envoyé le colis', traveller: 'votre voyageur' },
    body: (name: string, role: string) => `La livraison est confirmée. Comment s’est passée votre expérience avec ${name}, ${role} ?`,
    help: 'Choisissez de 1 à 5 étoiles et ajoutez un commentaire si vous le souhaitez. Votre avis honnête aide les autres membres à choisir avec qui envoyer ou transporter un colis.',
    cta: 'Laisser un avis', footer: 'Cet avis concerne l’autre personne de votre livraison. Il est facultatif.',
  },
  sw: {
    subject: 'Uwasilishaji umethibitishwa — toa maoni yako',
    heading: 'Uwasilishaji wako ulikuwaje?',
    roles: { sender: 'mtumaji wa kifurushi', traveller: 'msafiri wako' },
    body: (name: string, role: string) => `Uwasilishaji umethibitishwa. Uzoefu wako na ${name}, ${role}, ulikuwaje?`,
    help: 'Chagua nyota 1–5 na uongeze maoni ukipenda. Maoni yako ya kweli yanawasaidia wanachama wengine kuchagua mtu wa kutuma au kubeba naye kifurushi.',
    cta: 'Toa maoni', footer: 'Maoni haya yanamhusu mtu mwingine kwenye uwasilishaji wako. Si lazima kuyatoa.',
  },
};

export function deliveryReviewEmail(row: DeliveryReviewInvite) {
  const c = COPY[row.lang as keyof typeof COPY] ?? COPY.en;
  const role = c.roles[row.subject_role];
  const name = escapeHtml(row.subject_name || (row.lang === 'fr' ? 'ce membre' : row.lang === 'sw' ? 'mwanachama huyu' : 'this member'));
  return {subject: c.subject, html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#16362e">
    <div style="background:#0B3B2E;padding:24px;border-radius:16px;color:#fff"><h1 style="margin:0;font-size:24px">${c.heading}</h1></div>
    <p style="font-size:16px;line-height:1.6">${c.body(name, role)}</p>
    <p style="padding:16px;background:#f8f5ef;border-radius:12px">${escapeHtml(row.route)}</p>
    <p style="line-height:1.6">${c.help}</p>
    <a href="https://www.kifurushiapp.com/dashboard#review-${encodeURIComponent(row.match_id)}" style="display:inline-block;background:#C54B1B;color:white;padding:14px 22px;border-radius:12px;text-decoration:none;font-weight:bold">${c.cta}</a>
    <p style="font-size:12px;color:#60716a;margin-top:24px">${c.footer}</p></div>`};
}

// Runs in the existing authenticated minute-by-minute delivery email job.
// Both participants are invited, including the sender who confirmed receipt.
export async function sendDeliveryReviewEmails(admin: SupabaseClient) {
  const {data, error} = await admin.rpc('delivery_review_email_candidates');
  if (error) throw error;
  let sent = 0, failed = 0;
  for (const candidate of (data ?? []) as DeliveryReviewInvite[]) {
    try {
      const {data: fresh, error: recheckError} = await admin.rpc('delivery_review_email_candidates', {
        p_match_id: candidate.match_id, p_recipient_id: candidate.recipient_id,
      });
      if (recheckError) throw recheckError;
      const row = (fresh as DeliveryReviewInvite[] | null)?.find(r => r.match_id === candidate.match_id && r.recipient_id === candidate.recipient_id);
      if (!row) continue;
      const delivered = await sendTrackedEmail(admin, {
        // Shared with the older review follow-up so they cannot send duplicate invitations.
        key: `delivery-followup/${row.match_id}/review/${row.recipient_id}`,
        recipientId: row.recipient_id, matchId: row.match_id, kind: 'delivery_review',
        to: row.recipient_email, ...deliveryReviewEmail(row),
      });
      if (delivered) sent++; else failed++;
    } catch {
      // A failed recipient must not prevent their counterpart receiving an invitation.
      failed++;
    }
    await new Promise(resolve => setTimeout(resolve, 600));
  }
  return {sent, failed};
}
