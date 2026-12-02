import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { AgentButton, AgentCard, AgentLoadState, AgentMessage, PropertyFilter, styles } from '../../components/agent/AgentUI';
import { useAgentAction, useAgentResource } from '../../hooks/agent/useAgentResource';
import { dateTime, money, matchesRequestStatus, REQUEST_STATUS_FILTERS } from '../../utils/agent/rules';
import RequestDiscussion from '../../components/RequestDiscussion';

const KINDS = [
  { key: 'offers', label: 'Offers' },
  { key: 'applications', label: 'Rentals' },
  { key: 'viewings', label: 'Viewings' },
];

const COPY = {
  offers: {
    empty: 'No purchase offers.',
    hint: 'Accepting an offer rejects the other pending offers and sets the property to "Under offer".',
    yes: 'Accept offer', no: 'Reject offer',
  },
  applications: {
    empty: 'No rental applications.',
    hint: 'Accepting an application rejects the other pending ones and sets the property to "Under offer". Complete the rental from the property screen.',
    yes: 'Accept application', no: 'Reject application',
  },
  viewings: {
    empty: 'No viewing requests.',
    hint: 'The buyer sees your answer in My Activity.',
    yes: 'Confirm viewing', no: 'Decline viewing',
  },
};

// Agent "Requests" tab: what buyers sent (purchase offers, rental
// applications, viewing requests), with accept / reject buttons.
// `focus` (optional) starts the tab filtered on one property; the chips let
// the agent switch between the properties that have requests.
export default function AgentRequestsScreen({ service, scope, revision, onChanged, focus = null, initialKind = null }) {
  const [kind, setKind] = useState(initialKind || 'offers');
  const [only, setOnly] = useState(focus);
  // Opened from a "to answer" badge: show what waits for an answer, discussion open.
  const [status, setStatus] = useState(focus != null ? 'pending' : 'all');
  const resource = useAgentResource(() => {
    if (kind === 'applications') return service.loadApplications(scope);
    if (kind === 'viewings') return service.loadViewings(scope);
    return service.loadOffers(scope);
  }, [service, scope, revision, kind]);
  const copy = COPY[kind];
  const shown = resource.data?.filter((row) => (only == null || row.property_id === only) && matchesRequestStatus(row, status));
  return <ScrollView contentContainerStyle={styles.body}>
    <View style={styles.row}>{KINDS.map((k) => <AgentButton key={k.key} title={k.label}
      primary={kind === k.key} onPress={() => setKind(k.key)} />)}</View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={styles.row}>
        {REQUEST_STATUS_FILTERS.map((f) => {
          const count = (resource.data || []).filter((row) => matchesRequestStatus(row, f.key)).length;
          return <Pressable key={f.key} onPress={() => setStatus(f.key)}
            style={[styles.filterChip, status === f.key && styles.filterChipOn]}>
            <Text style={[styles.filterText, status === f.key && styles.filterTextOn]}>{f.label} ({count})</Text>
          </Pressable>;
        })}
      </View>
    </ScrollView>
    <PropertyFilter rows={resource.data} value={only} onChange={setOnly} />
    <AgentMessage>{copy.hint}</AgentMessage>
    <AgentLoadState resource={resource} empty={copy.empty}>
      {shown?.length === 0 && resource.data?.length ? <AgentMessage>Nothing matches this filter.</AgentMessage> : null}
      {shown?.map((row) => <RequestCard key={kind + (row.offer_id || row.application_id || row.viewing_id)}
        row={row} kind={kind} copy={copy} service={service} onChanged={onChanged} openDiscussion={focus != null} />)}
    </AgentLoadState>
  </ScrollView>;
}

function RequestCard({ row, kind, copy, service, onChanged, openDiscussion = false }) {
  const [decision, setDecision] = useState(null);
  const action = useAgentAction(onChanged);
  const pending = kind === 'viewings' ? row.status === 'requested' : row.status === 'pending';
  // Offers and applications can only be decided while the listing is active.
  const available = pending && (kind === 'viewings' || row.properties.status === 'active');
  const yes = kind === 'viewings' ? 'confirmed' : 'accepted';
  const no = kind === 'viewings' ? 'declined' : 'rejected';
  // When an agent is allocated, the agent decides on offers and applications; the
  // seller answers the agent through the messages.
  const agentDecides = kind !== 'viewings' && service.role === 'seller' && !!row.properties.agent_id;

  let detail;
  if (kind === 'offers') detail = money(row.amount);
  else if (kind === 'applications') detail = `Move-in date: ${row.move_in_date}${row.notes ? ` · ${row.notes}` : ''}`;
  else detail = dateTime(row.requested_datetime);

  function save() {
    if (kind === 'offers') return service.decideOffer(row.offer_id, decision);
    if (kind === 'applications') return service.decideApplication(row.application_id, decision);
    return service.decideViewing(row.viewing_id, decision);
  }

  return <AgentCard>
    <Text style={styles.heading}>{row.properties.title}</Text>
    <Text style={styles.text}>{detail}</Text>
    <Text style={styles.muted}>
      {row.buyer?.full_name || 'Buyer'} · {dateTime(row.created_at)} · Status: {row.status}
    </Text>
    {pending && !available ? <AgentMessage>The listing is no longer active, so this request cannot be decided.</AgentMessage> : null}
    {agentDecides ? (
      pending ? <AgentMessage>The agent allocated to this listing decides on offers and applications. Tell the agent what you want through the discussion below.</AgentMessage> : null
    ) : <View style={styles.row}>
      <AgentButton title={copy.yes} primary disabled={!available || action.busy} onPress={() => setDecision(yes)} />
      <AgentButton title={copy.no} disabled={!available || action.busy} onPress={() => setDecision(no)} />
    </View>}
    {decision ? <>
      <AgentMessage>Confirm: {decision}? This cannot be undone here.</AgentMessage>
      <AgentButton title={action.busy ? 'Saving…' : 'Confirm'} primary disabled={action.busy}
        onPress={async () => { if (await action.run(save, `Request ${decision}.`)) setDecision(null); }} />
      <AgentButton title="Cancel" disabled={action.busy} onPress={() => setDecision(null)} />
    </> : null}
    <AgentMessage error>{action.error}</AgentMessage>
    {kind !== 'viewings' && service.loadMessages ? (() => {
      const id = kind === 'offers' ? row.offer_id : row.application_id;
      const hasAgent = !!row.properties.agent_id;
      // Agent allocated: buyer <-> agent, and agent <-> seller to keep the seller informed.
      // No agent: buyer <-> seller directly.
      if (service.role === 'agent') return <>
        <RequestDiscussion service={service} kind={kind} id={id} channel="buyer" who="buyer" defaultOpen={openDiscussion} />
        <RequestDiscussion service={service} kind={kind} id={id} channel="team" who="seller" defaultOpen={openDiscussion} />
      </>;
      return hasAgent
        ? <RequestDiscussion service={service} kind={kind} id={id} channel="team" who="agent" defaultOpen={openDiscussion} />
        : <RequestDiscussion service={service} kind={kind} id={id} channel="buyer" who="buyer" defaultOpen={openDiscussion} />;
    })() : null}
  </AgentCard>;
}
