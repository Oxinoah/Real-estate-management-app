import { supabase } from '../lib/supabase';

// Messages exchanged on an offer by its buyer, the seller and the agent.
export async function loadMessages(offerId) {
  const { data, error } = await supabase
    .from('offer_messages')
    .select('message_id, body, created_at, sender_id, sender:profiles!sender_id(full_name, role)')
    .eq('offer_id', offerId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return data;
}

export async function sendMessage(offerId, senderId, body) {
  const { error } = await supabase
    .from('offer_messages')
    .insert({ offer_id: offerId, sender_id: senderId, body: body.trim() });
  if (error) throw new Error(error.message);
}
