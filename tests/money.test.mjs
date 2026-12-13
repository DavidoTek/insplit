// Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAmount, splitEven, invoiceShares, invoiceTotal, personTotals, invoiceKind,
  involvedPeople, formatMoney, formatInput, currencyDigits,
} from '../js/money.js';

test('parseAmount: common formats', () => {
  assert.equal(parseAmount(''), 0);
  assert.equal(parseAmount('  '), 0);
  assert.equal(parseAmount('12'), 1200);
  assert.equal(parseAmount('12,5'), 1250);
  assert.equal(parseAmount('12.50'), 1250);
  assert.equal(parseAmount('0,05'), 5);
  assert.equal(parseAmount(',5'), 50);
  assert.equal(parseAmount('12.'), 1200);
  assert.equal(parseAmount('1.234,56'), 123456);
  assert.equal(parseAmount('1,234.56'), 123456);
  assert.equal(parseAmount('1.500'), 150000);
  assert.equal(parseAmount('1 500,00'), 150000);
  assert.equal(parseAmount("1'500.00"), 150000);
  assert.equal(parseAmount('1.234.567'), 123456700);
});

test('parseAmount: sums', () => {
  assert.equal(parseAmount('4,50+3'), 750);
  assert.equal(parseAmount('1+2+3,33'), 633);
});

test('parseAmount: invalid input', () => {
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount('-5'), null);
  assert.equal(parseAmount('12,345,6'), null);
  assert.equal(parseAmount('1,999'), 199900); // thousands
  assert.equal(parseAmount('1.2345'), null);
  assert.equal(parseAmount('5+'), null);
  assert.equal(parseAmount('.'), null);
  assert.equal(parseAmount('1e5'), null);
});

test('parseAmount: currencies without decimals', () => {
  assert.equal(currencyDigits('JPY'), 0);
  assert.equal(parseAmount('1500', 0), 1500);
  assert.equal(parseAmount('1.500', 0), 1500);
  assert.equal(parseAmount('12.5', 0), null);
});

test('splitEven: parts always add up', () => {
  assert.deepEqual(splitEven(1000, ['a', 'b', 'c']), { a: 334, b: 333, c: 333 });
  assert.deepEqual(splitEven(2, ['a', 'b', 'c']), { a: 1, b: 1, c: 0 });
  assert.deepEqual(splitEven(500, []), {});
  for (let amount = 0; amount < 500; amount += 7) {
    for (let n = 1; n < 8; n++) {
      const ids = Array.from({ length: n }, (_, i) => 'p' + i);
      const parts = Object.values(splitEven(amount, ids));
      assert.equal(parts.reduce((s, v) => s + v, 0), amount);
      if (parts.length) assert.ok(Math.max(...parts) - Math.min(...parts) <= 1);
    }
  }
});

const people = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
const order = people.map((p) => p.id);

test('all four invoice types', () => {
  const individual = { shared: 0, splitAmong: [], amounts: { b: 1200 } };
  const even = { shared: 9000, splitAmong: ['a', 'b', 'c'], amounts: {} };
  const different = { shared: 0, splitAmong: [], amounts: { a: 1000, c: 2550 } };
  const mixed = { shared: 1000, splitAmong: ['a', 'b', 'c'], amounts: { a: 2000, b: 1500 } };

  assert.equal(invoiceKind(individual), 'individual');
  assert.equal(invoiceKind(even), 'shared');
  assert.equal(invoiceKind(different), 'shared');
  assert.equal(invoiceKind(mixed), 'shared');

  assert.deepEqual(invoiceShares(individual, order), { b: 1200 });
  assert.deepEqual(invoiceShares(even, order), { a: 3000, b: 3000, c: 3000 });
  assert.deepEqual(invoiceShares(different, order), { a: 1000, c: 2550 });
  assert.deepEqual(invoiceShares(mixed, order), { a: 2334, b: 1833, c: 333 });

  assert.equal(invoiceTotal(mixed), 4500);
  const totals = personTotals(people, [individual, even, different, mixed]);
  assert.deepEqual(totals, { a: 6334, b: 6033, c: 5883 });
  const sumTotals = Object.values(totals).reduce((s, v) => s + v, 0);
  const sumInvoices = [individual, even, different, mixed].reduce((s, i) => s + invoiceTotal(i), 0);
  assert.equal(sumTotals, sumInvoices);
});

test('even split only between selected people', () => {
  const inv = { shared: 1001, splitAmong: ['c', 'a'], amounts: {} };
  // order follows the event's people order, not splitAmong's order
  assert.deepEqual(invoiceShares(inv, order), { a: 501, c: 500 });
  assert.deepEqual(involvedPeople(inv, order), ['a', 'c']);
});

test('formatting', () => {
  assert.equal(formatMoney(123456, 'EUR', 'de-DE').replace(/\s/g, ' '), '1.234,56 €');
  assert.equal(formatMoney(123456, 'USD', 'en-US'), '$1,234.56');
  assert.equal(formatMoney(1500, 'JPY', 'en-US'), '¥1,500');
  assert.equal(formatInput(123456, 2, 'de-DE'), '1234,56');
  assert.equal(formatInput(0, 2, 'de-DE'), '');
  // round trip
  for (const v of [1, 99, 100, 123456, 999999]) {
    assert.equal(parseAmount(formatInput(v, 2, 'de-DE')), v);
    assert.equal(parseAmount(formatInput(v, 2, 'en-US')), v);
  }
});
