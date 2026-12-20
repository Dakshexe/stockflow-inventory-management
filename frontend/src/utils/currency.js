export const displayCurrency = 'INR';
const formatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: displayCurrency,
});

/** Format a decimal string from PostgreSQL for display. Currency conversion is outside this helper. */
export function formatCurrency(amount) {
  return formatter.format(amount);
}
