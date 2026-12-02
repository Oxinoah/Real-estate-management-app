import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import Screen from '../components/Screen';
import TabBar, { BUYER_TABS } from '../components/TabBar';
import { colors } from '../theme';
import { supabase } from '../lib/supabase';
import OfferThread from '../components/OfferThread';

const STATUS = {
  pending: 'Pending',
  accepted: 'Accepted',
  rejected: 'Rejected',
  requested: 'Requested',
  confirmed: 'Confirmed',
  declined: 'Declined',
};

const date = (value) => new Date(value).toLocaleDateString('en-GB');
const dateTime = (value) =>
  new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

// What each section reads from Supabase and how a row is displayed.
const SECTIONS = [
  {
    key: 'offers',
    title: 'Offers',
    empty: 'You have not made any offers yet.',
    select: 'offer_id, amount, status, created_at, properties(title, location, agent_id)',
    idField: 'offer_id',
    withdrawable: true,
    threadKind: 'offers',
    right: (r) => `€${Math.round(r.amount).toLocaleString('en-GB')}`,
    line: (r) => `${r.properties?.location} · ${date(r.created_at)}`,
  },
  {
    key: 'rental_applications',
    title: 'Rental applications',
    empty: 'You have not applied for any rental yet.',
    select: 'application_id, move_in_date, notes, status, created_at, properties(title, location, agent_id)',
    idField: 'application_id',
    withdrawable: true,
    threadKind: 'applications',
    right: () => null,
    line: (r) => `Move-in ${date(r.move_in_date)} · sent ${date(r.created_at)}`,
  },
  {
    key: 'enquiries',
    title: 'Enquiries',
    empty: 'You have not sent any enquiries yet.',
    select: 'enquiry_id, message, response, created_at, properties(title)',
    idField: 'enquiry_id',
    right: () => null,
    status: (r) => (r.response ? 'Answered' : 'Waiting'),
    line: (r) => `“${r.message}”`,
    extra: (r) => (r.response ? `Answer: ${r.response}` : null),
  },
  {
    key: 'viewings',
    title: 'Viewing requests',
    empty: 'You have not requested any viewing yet.',
    select: 'viewing_id, requested_datetime, status, created_at, properties(title, location)',
    idField: 'viewing_id',
    right: () => null,
    line: (r) => dateTime(r.requested_datetime),
  },
];

// Past: what the buyer bought or rented (accepted offer / application on a
// listing that is now sold or rented), one line with the date.
function PastSection({ userId }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    const load = (table, idField, label) => supabase.from(table)
      .select(`${idField}, properties!inner(title, location, status, updated_at)`)
      .eq('buyer_id', userId).eq('status', 'accepted').in('properties.status', ['sold', 'rented'])
      .then(({ data }) => (data || []).map((r) => ({ id: `${table}:${r[idField]}`, label, ...r.properties })));
    Promise.all([load('offers', 'offer_id', 'Bought'), load('rental_applications', 'application_id', 'Rented')])
      .then(([a, b]) => setRows([...a, ...b].sort((x, y) => new Date(y.updated_at) - new Date(x.updated_at))))
      .catch(() => setRows([]));
  }, [userId]);
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Past</Text>
      {!rows ? <Text style={styles.empty}>Loading…</Text>
        : rows.length === 0 ? <Text style={styles.empty}>Nothing bought or rented yet.</Text>
        : rows.map((r) => (
          <Text key={r.id} style={styles.empty}>
            {r.label} · {r.title} ({r.location}) · {date(r.updated_at)}
          </Text>
        ))}
    </View>
  );
}

// Buyer "My Activity" tab (component "Track My Activity"): everything the
// buyer has sent, read from Supabase, with its current status.
export default function BuyerActivityScreen({ session, onTabChange }) {
  const [data, setData] = useState({});
  const [error, setError] = useState(null);
  // "offers:12" or "rental_applications:12": offer and application ids can be equal.
  const [confirming, setConfirming] = useState(null);
  const [openThread, setOpenThread] = useState(null);

  // Delete of CRUD: the buyer withdraws an offer / application still pending.
  const withdraw = async (s, id) => {
    const { data: gone, error: err } = await supabase
      .from(s.key)
      .delete()
      .eq(s.idField, id)
      .select();
    setConfirming(null);
    if (err || !gone || gone.length === 0) {
      setError(err ? err.message : 'This request was already answered and cannot be withdrawn.');
      return;
    }
    setError(null);
    setData((current) => ({ ...current, [s.key]: current[s.key].filter((r) => r[s.idField] !== id) }));
  };

  useEffect(() => {
    SECTIONS.forEach((s) => {
      supabase
        .from(s.key)
        .select(s.select)
        .eq('buyer_id', session.user.id)
        .order('created_at', { ascending: false })
        .then(({ data: rows, error: err }) => {
          if (err) setError(err.message);
          else setData((current) => ({ ...current, [s.key]: rows }));
        });
    });
  }, []);

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.role}>Buyer</Text>
        <Text style={styles.title}>My Activity</Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {error ? <Text style={styles.empty}>Could not load some activity: {error}</Text> : null}
        {SECTIONS.map((s) => {
          const rows = data[s.key];
          return (
            <View key={s.key} style={styles.card}>
              <Text style={styles.cardTitle}>{s.title}</Text>
              {!rows ? (
                <Text style={styles.empty}>Loading…</Text>
              ) : rows.length === 0 ? (
                <Text style={styles.empty}>{s.empty}</Text>
              ) : (
                rows.map((r) => (
                  <View key={r[s.idField]} style={styles.row}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.rowTitle}>{r.properties?.title}</Text>
                      <Text style={styles.empty}>{s.line(r)}</Text>
                      {s.extra && s.extra(r) ? <Text style={styles.empty}>{s.extra(r)}</Text> : null}
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      {s.right(r) ? <Text style={styles.rowTitle}>{s.right(r)}</Text> : null}
                      <Text style={styles.empty}>{s.status ? s.status(r) : STATUS[r.status] || r.status}</Text>
                      {s.withdrawable && r.status === 'pending' ? (
                        confirming === `${s.key}:${r[s.idField]}` ? (
                          <TouchableOpacity onPress={() => withdraw(s, r[s.idField])}>
                            <Text style={styles.withdrawConfirm}>Confirm withdraw</Text>
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity onPress={() => setConfirming(`${s.key}:${r[s.idField]}`)}>
                            <Text style={styles.withdraw}>Withdraw</Text>
                          </TouchableOpacity>
                        )
                      ) : null}
                      {s.threadKind ? (
                        <TouchableOpacity onPress={() => setOpenThread(openThread === `${s.key}:${r[s.idField]}` ? null : `${s.key}:${r[s.idField]}`)}>
                          <Text style={styles.withdraw}>{openThread === `${s.key}:${r[s.idField]}` ? 'Hide messages' : 'Messages'}</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                    {s.threadKind && openThread === `${s.key}:${r[s.idField]}` ? (
                      <View style={{ width: '100%' }}>
                        <OfferThread kind={s.threadKind} id={r[s.idField]} userId={session.user.id}
                          who={r.properties?.agent_id ? 'agent' : 'seller'} />
                      </View>
                    ) : null}
                  </View>
                ))
              )}
            </View>
          );
        })}
        <PastSection userId={session.user.id} />
      </ScrollView>

      <TabBar tabs={BUYER_TABS} active="activity" onChange={onTabChange} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  withdraw: { fontSize: 12, fontWeight: '600', color: colors.muted, textDecorationLine: 'underline' },
  withdrawConfirm: { fontSize: 12, fontWeight: '700', color: '#B3261E' },
  header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
  role: { fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: colors.muted },
  title: { fontSize: 19, fontWeight: '700', color: colors.text },
  body: { paddingHorizontal: 20, paddingBottom: 16, gap: 14 },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 16,
    gap: 6,
  },
  cardTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingTop: 10,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  rowTitle: { fontSize: 13, fontWeight: '600', color: colors.text },
  empty: { fontSize: 12, color: colors.muted },
});
