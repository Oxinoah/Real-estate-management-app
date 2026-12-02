import test from 'node:test';
import assert from 'node:assert/strict';
import { minimumOffer, offerError } from '../../src/utils/offers.js';

const sale = { transaction_type: 'sale', price: 500000 };
const rent = { transaction_type: 'rent', price: 1500 };

test('minimum offer is 60% of the price', () => {
  assert.equal(minimumOffer(500000), 300000);
  assert.equal(minimumOffer(333333), 200000);
});

test('offer below 60% is refused, 60% exactly is accepted', () => {
  assert.match(offerError(299999, sale), /60%/);
  assert.equal(offerError(300000, sale), null);
  assert.equal(offerError(450000, sale), null);
});

test('invalid amounts are refused', () => {
  assert.ok(offerError(0, sale));
  assert.ok(offerError(NaN, sale));
});

test('60% rule only applies to sales', () => {
  assert.equal(offerError(100, rent), null);
});
