"use client";
import { supabase } from './supabase';
export type DeliveryEngagementKind = 'viewed' | 'whatsapp_opened' | 'whatsapp_returned' | 'whatsapp_prompt';
/** Operational counts never block a delivery action or send message contents. */
export async function recordDeliveryEngagement(matchId: string, kind: DeliveryEngagementKind): Promise<void> {
 try { await supabase.rpc('record_delivery_engagement', { p_match: matchId, p_kind: kind }); } catch { /* Best effort. */ }
}
