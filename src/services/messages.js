// Seller <-> agent discussion about one offer or one rental application
// (teacher feedback: see the communication between the agent and the seller
// for the offers). Table `request_messages`, supabase/schema_06_feedback.sql.
// Only the seller of the property and the agents can read and write it; the
// buyer never sees it. Used by sellerService and agentService.

const SENDER = 'sender:profiles!sender_id(full_name,role)';

// kind: 'offers' or 'applications' (the Requests tab names).
function column(kind) {
  if (kind === 'offers') return 'offer_id';
  if (kind === 'applications') return 'application_id';
  throw new Error('A discussion belongs to an offer or a rental application.');
}

export function messageFunctions(client, userId) {
  async function run(query, context) {
    const { data, error } = await query;
    if (error?.code === '42P01' || error?.code === 'PGRST205') {
      throw new Error('Run supabase/schema_06_feedback.sql in the Supabase SQL Editor first.');
    }
    if (error) throw new Error(`${context} ${error.message || 'The request failed.'}`);
    return data;
  }

  return {
    // Oldest first, like a chat.
    // channel: 'buyer' (buyer <-> agent, or buyer <-> seller when no agent is
    // allocated) or 'team' (agent <-> seller, the buyer does not see it).
    loadMessages(kind, id, channel = 'buyer') {
      return run(client.from('request_messages')
        .select(`message_id,body,created_at,sender_id,${SENDER}`)
        .eq(column(kind), id)
        .eq('channel', channel)
        .order('created_at', { ascending: true }), 'Could not load the discussion.');
    },

    sendMessage(kind, id, body, channel = 'buyer') {
      const text = String(body ?? '').trim();
      if (!text) return Promise.reject(new Error('Write a message first.'));
      if (text.length > 1000) return Promise.reject(new Error('A message is limited to 1000 characters.'));
      return run(client.from('request_messages')
        .insert({ [column(kind)]: id, sender_id: userId, body: text, channel })
        .select().single(), 'Could not send the message.');
    },
  };
}
