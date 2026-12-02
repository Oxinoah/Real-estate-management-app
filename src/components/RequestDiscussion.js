import React, { useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { AgentButton, AgentField, AgentLoadState, AgentMessage, styles as ui } from './agent/AgentUI';
import { useAgentAction, useAgentResource } from '../hooks/agent/useAgentResource';
import { colors } from '../theme';
import { dateTime } from '../utils/agent/rules';

// Discussion about one offer or rental application (teacher feedback).
//   channel 'buyer': the buyer talks to the agent, or directly to the seller
//                    when no agent is allocated (the buyer sees it in My Activity)
//   channel 'team':  the agent keeps the seller informed (the buyer does not see it)
// `who` names the other side in the labels. service: sellerService or agentService.
export default function RequestDiscussion({ service, kind, id, channel = 'buyer', who = 'buyer', defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [text, setText] = useState('');
  const [revision, setRevision] = useState(0);
  const messages = useAgentResource(() => (open ? service.loadMessages(kind, id, channel) : Promise.resolve([])),
    [service, kind, id, channel, open, revision]);
  const action = useAgentAction(() => setRevision((r) => r + 1));
    const count = open && messages.data ? ` (${messages.data.length})` : '';

  async function send() {
    if (await action.run(() => service.sendMessage(kind, id, text, channel), null)) setText('');
  }

  return <View style={local.box}>
    <AgentButton title={`${open ? 'Hide' : 'Open'} discussion with the ${who}${count}`}
      onPress={() => setOpen(!open)} />
    {open ? <View style={ui.stack}>
      <AgentLoadState resource={messages} empty={`No message yet. Write to the ${who}.`}>
        {(messages.data || []).map((m) => {
          const mine = m.sender_id === (service.sellerId || service.agentId);
          return <View key={m.message_id} style={[local.bubble, mine ? local.mine : local.theirs]}>
            <Text style={[local.who, mine && local.mineText]}>
              {mine ? 'You' : `${m.sender?.full_name || 'Unknown'} (${m.sender?.role || ''})`} · {dateTime(m.created_at)}
            </Text>
            <Text style={[local.body, mine && local.mineText]}>{m.body}</Text>
          </View>;
        })}
      </AgentLoadState>
      <AgentField label={`Your message to the ${who}`} value={text} onChangeText={setText} multiline
        placeholder={who === 'buyer' ? 'e.g. Can you improve your offer?' : who === 'agent' ? 'e.g. Please accept the best offer.' : 'e.g. Best offer so far: I recommend accepting it.'} />
      <AgentButton title={action.busy ? 'Sending…' : 'Send'} primary disabled={action.busy || !text.trim()} onPress={send} />
      <AgentMessage error>{action.error}</AgentMessage>
    </View> : null}
  </View>;
}

const local = StyleSheet.create({
  box: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 8 },
  bubble: { borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, maxWidth: '88%', gap: 2 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.text },
  theirs: { alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.border },
  who: { fontSize: 10, color: colors.muted },
  body: { fontSize: 13, color: colors.text },
  mineText: { color: '#fff' },
});
