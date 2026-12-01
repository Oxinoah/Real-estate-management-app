// Offer rules shared by the app (the database enforces the same rule).
export const MIN_OFFER_RATIO = 0.6; // an offer cannot be below 60% of the price

export function minimumOffer(price) {
  return Math.ceil(Number(price) * MIN_OFFER_RATIO);
}

// Returns an error message, or null when the amount is a valid offer.
export function offerError(amount, property) {
  if (!amount || amount <= 0) return 'Enter a valid offer amount.';
  if (property.transaction_type === 'sale' && amount < Number(property.price) * MIN_OFFER_RATIO) {
    return `An offer cannot be below 60% of the asking price (minimum €${minimumOffer(property.price).toLocaleString('en-GB')}).`;
  }
  return null;
}
