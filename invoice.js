const EXAMPLE = '10 hours of consulting for Acme Corp at $120/hour, due in 30 days';

function dateValue(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

function followingDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return dateValue(result);
}

function scaled(value, places) {
  const [whole, fraction = ''] = String(value).split('.');
  return Number(whole) * 10 ** places + Number(fraction.padEnd(places, '0').slice(0, places));
}

function calculate(items, tax) {
  const amounts = items.map(({ quantity, rate }) => Number((BigInt(scaled(quantity, 3)) * BigInt(scaled(rate, 2)) + 500n) / 1000n));
  const subtotal = amounts.reduce((sum, amount) => sum + amount, 0);
  const taxRate = scaled(tax, 2);
  const taxAmount = Math.floor(subtotal / 10000) * taxRate
    + Math.floor(((subtotal % 10000) * taxRate + 5000) / 10000);
  return { amounts, subtotal, taxAmount, total: subtotal + taxAmount };
}

function money(cents, currency) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' }).format(cents / 100);
}

function displayDate(value) {
  return value ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date(value + 'T12:00:00')) : '—';
}
