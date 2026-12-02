import test from 'node:test';
import assert from 'node:assert/strict';
import { minimumOffer } from '../src/utils/agent/rules.js';
import { messageFunctions } from '../src/services/messages.js';
import { createSellerService } from '../src/services/seller/sellerService.js';

// Chainable fake of the Supabase query builder; answers come from `results` in order.
function fakeClient(...results) {
  const calls = [];
  let i = 0;
  const next = () => results[Math.min(i++, results.length - 1)];
  const builder = new Proxy({}, {
    get(_, name) {
      if (name === 'then') return (resolve) => resolve(next());
      return (...args) => { calls.push([name, ...args]); return builder; };
    },
  });
  return { calls, from: (table) => { calls.push(['from', table]); return builder; } };
}
const ok = (data) => ({ data, error: null });

test('an offer must be at least 60% of the asking price', () => {
  assert.equal(minimumOffer(485000), 291000);
  assert.equal(minimumOffer('1001'), 601);
});

test('discussion messages are attached to an offer or an application, with the sender', async () => {
  const client = fakeClient(ok({ message_id: 1 }));
  const m = messageFunctions(client, 'seller-1');
  await m.sendMessage('offers', 7, '  Wait for one more offer  ');
  const insert = client.calls.find((c) => c[0] === 'insert')[1];
  assert.deepEqual(insert, { offer_id: 7, sender_id: 'seller-1', body: 'Wait for one more offer', channel: 'buyer' });
  await m.sendMessage('offers', 7, 'FYI', 'team');
  assert.equal(client.calls.filter((c) => c[0] === 'insert').pop()[1].channel, 'team');
  await m.loadMessages('applications', 3);
  assert.ok(client.calls.some((c) => c[0] === 'eq' && c[1] === 'application_id' && c[2] === 3));
  await assert.rejects(m.sendMessage('offers', 7, '   '), /Write a message/);
  await assert.rejects(m.sendMessage('offers', 7, 'x'.repeat(1001)), /1000 characters/);
});

test('a missing table gives a clear "run schema_06" message', async () => {
  const client = fakeClient({ data: null, error: { code: 'PGRST205', message: 'not found' } });
  await assert.rejects(messageFunctions(client, 'a').loadMessages('offers', 1), /schema_06_feedback/);
});

test('a seller sees the agents with their number of listings and can allocate one', async () => {
  const client = fakeClient(
    ok([{ id: 'a1', full_name: 'Alex' }, { id: 'a2', full_name: 'Jordan' }]),
    ok([{ agent_id: 'a1' }, { agent_id: 'a1' }, { agent_id: 'a2' }]),
    ok({ property_id: 5, agent_id: 'a2' }),
  );
  const seller = createSellerService(client, 's1');
  assert.deepEqual((await seller.loadAgents()).map((a) => a.listings), [2, 1]);
  await seller.allocateAgent({ property_id: 5, status: 'active', updated_at: 't' }, 'a2');
  assert.ok(client.calls.some((c) => c[0] === 'update' && c[1].agent_id === 'a2'));
  await assert.rejects(seller.allocateAgent({ property_id: 5, status: 'sold' }, 'a2'), /closed/);
});
