import { MIN_OFFER_RATIO, minimumOffer } from './agent/rules.js';

export { MIN_OFFER_RATIO, minimumOffer };

// Returns an error message, or null when the amount is a valid offer.
export function offerError(amount, property) {
  if (!amount || amount <= 0) return 'Enter a valid offer amount.';
  if (property.transaction_type === 'sale' && amount < Number(property.price) * MIN_OFFER_RATIO) {
    return `An offer cannot be below 60% of the asking price (minimum €${minimumOffer(property.price).toLocaleString('en-GB')}).`;
  }
  return null;
}
