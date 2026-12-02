import test from 'node:test';
import assert from 'node:assert/strict';
import { isPast, matchesRequestStatus, filterPortfolio, neighbours, pendingWork, portfolioSummary } from '../../src/utils/agent/rules.js';

const flat = {
  property_id: 1, title: 'Canal flat', location: 'London W9', status: 'active', seller: { full_name: 'Sam' },
  offers: [{ status: 'pending' }, { status: 'rejected' }],
  rental_applications: [],
  viewings: [{ status: 'requested' }, { status: 'confirmed' }],
  enquiries: [{ response: null }, { response: 'Yes' }, { response: '  ' }],
};
const house = { property_id: 2, title: 'Family house', location: 'Leeds', status: 'under_offer', seller: { full_name: 'Tom' } };
const studio = {
  property_id: 3, title: 'Studio', location: 'London NW1', status: 'active', seller: { full_name: 'Tom' },
  rental_applications: [{ status: 'pending' }, { status: 'pending' }],
};

test('pending work counts only what still needs an answer', () => {
  assert.deepEqual(pendingWork(flat), { offers: 1, applications: 0, viewings: 1, enquiries: 2, total: 4 });
  assert.equal(pendingWork(house).total, 0);
});

test('portfolio summary counts listings by status and all waiting requests', () => {
  const summary = portfolioSummary([flat, house, studio]);
  assert.equal(summary.count, 3);
  assert.equal(summary.byStatus.active, 2);
  assert.equal(summary.byStatus.under_offer, 1);
  assert.equal(summary.waiting, 6);
});

test('filter by status, search title / location / seller, sort by attention', () => {
  const all = [flat, house, studio];
  assert.deepEqual(filterPortfolio(all, { status: 'active' }).map((p) => p.property_id), [1, 3]);
  assert.deepEqual(filterPortfolio(all, { search: 'london' }).map((p) => p.property_id), [1, 3]);
  assert.deepEqual(filterPortfolio(all, { search: 'tom house' }).map((p) => p.property_id), [2]);
  assert.deepEqual(filterPortfolio(all, { sort: 'attention' }).map((p) => p.property_id), [1, 3, 2]);
  assert.deepEqual(filterPortfolio(all).map((p) => p.property_id), [1, 2, 3]);
});

test('previous / next follow the list the agent came from', () => {
  assert.deepEqual(neighbours([4, 8, 2], 8), { index: 1, total: 3, previous: 4, next: 2 });
  assert.deepEqual(neighbours([4, 8, 2], 4), { index: 0, total: 3, previous: null, next: 8 });
  assert.equal(neighbours([4, 8, 2], 99).index, -1);
});

import { createAgentService } from '../../src/services/agent/agentService.js';

function fakeClient(result) {
  const calls = [];
  const builder = new Proxy({}, {
    get(_, name) {
      if (name === 'then') return (resolve) => resolve(result);
      return (...args) => { calls.push([name, ...args]); return builder; };
    },
  });
  return { calls, from: (table) => { calls.push(['from', table]); return builder; } };
}

test('the portfolio is loaded with the requests waiting on each property', async () => {
  const client = fakeClient({ data: [], error: null });
  await createAgentService(client, 'a').loadPortfolio('mine');
  const select = client.calls.find((c) => c[0] === 'select')[1];
  for (const part of ['offers(status)', 'rental_applications(status)', 'viewings(status)', 'enquiries(response)']) {
    assert.ok(select.includes(part), part);
  }
});

test("an agent has no way to assign themselves a listing (only the seller allocates)", () => {
  const service = createAgentService(fakeClient({ data: [], error: null }), 'a');
  assert.equal(service.assign, undefined);
  assert.equal(service.assignMany, undefined);
});

test('requests can be filtered by status (offers, applications and viewings)', () => {
  const rows = [{ status: 'pending' }, { status: 'requested' }, { status: 'accepted' }, { status: 'confirmed' }, { status: 'rejected' }, { status: 'declined' }];
  assert.equal(rows.filter((r) => matchesRequestStatus(r, 'all')).length, 6);
  assert.equal(rows.filter((r) => matchesRequestStatus(r, 'pending')).length, 2);
  assert.equal(rows.filter((r) => matchesRequestStatus(r, 'accepted')).length, 2);
  assert.equal(rows.filter((r) => matchesRequestStatus(r, 'rejected')).length, 2);
});

test('sold and rented listings leave the main list and move to Past', () => {
  const sold = { ...flat, property_id: 9, status: 'sold' };
  const rented = { ...flat, property_id: 10, status: 'rented' };
  const all = [flat, sold, rented];
  assert.deepEqual(filterPortfolio(all).map((p) => p.property_id), [1]);
  assert.deepEqual(filterPortfolio(all, { status: 'past' }).map((p) => p.property_id), [9, 10]);
  assert.equal(isPast(flat), false);
  assert.equal(isPast(sold) && isPast(rented), true);
});
