import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { colors } from '../theme';
import { loadMessages, sendMessage } from '../services/offerMessages';

const ROLE = { buyer: 'Buyer', seller: 'Seller', agent: 'Agent' };
const time = (v) => new Date(v).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' });

// Conversation on one offer. Used by the Buyer, Seller and Agent screens:
// <OfferThread offerId={offer.offer_id} userId={session.user.id} />
export default function OfferThread({ offerId, userId }) {
  const [messages, setMessages] = useState(null);
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);

  const refresh = () =>
    loadMessages(offerId).then(setMessages).catch((e) => setError(e.message));

  useEffect(() => {
    refresh();
  }, [offerId]);

  async function send() {
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await sendMessage(offerId, userId, text);
      setText('');
      setError(null);
      await refresh();
    } catch (e) {
      setError(e.message);
    }
    setSending(false);
  }

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Messages on this offer</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!messages ? <Text style={styles.muted}>Loading…</Text> : null}
      {messages && messages.length === 0 ? <Text style={styles.muted}>No messages yet.</Text> : null}
      {(messages || []).map((m) => (
        <View key={m.message_id} style={[styles.bubble, m.sender_id === userId && styles.mine]}>
          <Text style={styles.meta}>
            {m.sender_id === userId ? 'You' : m.sender?.full_name || 'User'} ({ROLE[m.sender?.role] || '—'}) · {time(m.created_at)}
          </Text>
          <Text style={styles.body}>{m.body}</Text>
        </View>
      ))}
      <TextInput
        style={styles.input}
        placeholder="Write a message"
        value={text}
        onChangeText={setText}
        multiline
      />
      <TouchableOpacity style={[styles.button, (!text.trim() || sending) && { opacity: 0.5 }]} onPress={send} disabled={!text.trim() || sending}>
        <Text style={styles.buttonText}>{sending ? 'Sending…' : 'Send message'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.divider },
  title: { fontSize: 12, fontWeight: '700', color: colors.text },
  muted: { fontSize: 12, color: colors.muted },
  error: { fontSize: 12, color: colors.error },
  bubble: { borderWidth: 1, borderColor: colors.divider, borderRadius: 6, padding: 8, gap: 2 },
  mine: { backgroundColor: '#f4f4f4' },
  meta: { fontSize: 10, color: colors.muted },
  body: { fontSize: 13, color: colors.text },
  input: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: 6, padding: 8, minHeight: 40, fontSize: 13, textAlignVertical: 'top' },
  button: { alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.text, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 12 },
  buttonText: { fontSize: 12, fontWeight: '600', color: colors.text },
});
