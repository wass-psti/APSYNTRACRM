import test from 'node:test';
import assert from 'node:assert/strict';
import { TRADELINK_CURRENCIES } from '../tradelink-finance.js';
import {
  proposedQuotationApprovalRoute as route
} from '../tradelink/quotation-approval-routing.js';

const heads = ['sales-head', 'rd-head', 'ifab-head'];
const quote = (currency, phpTotalCentavos, isApsCreator = false) =>
  route({ documentType: 'quotation', currency, phpTotalCentavos, isApsCreator });

test('ordinary local quotations below threshold require exactly three heads', () => {
  for (const amount of [0, 1, 99_999_999]) {
    assert.deepEqual(quote('PHP', amount), {
      policy: 'quotation-local-heads-v1', requiredApprovers: heads
    });
  }
});

test('APS retains proposed exemption only below local threshold', () => {
  for (const amount of [0, 1, 99_999_999]) {
    assert.deepEqual(quote('PHP', amount, true), {
      policy: 'quotation-local-gm-exempt-v1', requiredApprovers: []
    });
  }
});

for (const isApsCreator of [false, true]) {
  for (const amount of [100_000_000, 100_000_001, 900_000_000]) {
    test('local threshold and above: ' + amount + ', APS=' + isApsCreator, () => {
      assert.deepEqual(quote('PHP', amount, isApsCreator), {
        policy: 'quotation-local-high-v1', requiredApprovers: [...heads, 'gm']
      });
    });
  }
}

for (const currency of TRADELINK_CURRENCIES.filter(value => value !== 'PHP')) {
  for (const isApsCreator of [false, true]) {
    test(currency + ' requires GM only for every amount, APS=' + isApsCreator, () => {
      for (const amount of [undefined, 0, 1, 99_999_999, 100_000_000, 900_000_000]) {
        assert.deepEqual(quote(currency, amount, isApsCreator), {
          policy: 'quotation-foreign-gm-v1', requiredApprovers: ['gm']
        });
      }
    });
  }
}

test('non-quotation document policies remain outside this resolver', () => {
  for (const documentType of ['esi', 'po', 'packing', 'delivery', 'payment']) {
    assert.equal(route({ documentType }), null);
  }
});

test('invalid currency and missing creator classification cannot resolve a route', () => {
  for (const currency of [undefined, '', 'php', 'ZZZ']) {
    assert.throws(() => quote(currency, 1), RangeError);
  }
  for (const isApsCreator of [null, 'true', 1]) {
    assert.throws(() => quote('PHP', 1, isApsCreator), TypeError);
  }
  assert.throws(() => route({ documentType: 'quotation', currency: 'USD' }), TypeError);
});

test('local threshold compares safe integer centavos only', () => {
  for (const amount of [undefined, null, -1, NaN, Infinity, 0.1, '100000000', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => quote('PHP', amount), RangeError);
  }
});

test('returned arrays cannot mutate the next quotation route', () => {
  quote('PHP', 1).requiredApprovers.push('gm');
  assert.deepEqual(quote('PHP', 1).requiredApprovers, heads);
});

test('signed creator exemption takes precedence over amount and currency routing', () => {
  for (const currency of TRADELINK_CURRENCIES) {
    for (const amount of [0, 99_999_999, 100_000_000, 100_000_001, 900_000_000]) {
      assert.deepEqual(route({ documentType: 'quotation', currency, phpTotalCentavos: amount,
        isApsCreator: true, creatorApprovalFree: true }), {
        policy: 'gm-creator-approval-free-v1', requiredApprovers: []
      });
    }
  }
  assert.throws(() => route({documentType: 'quotation', currency: 'PHP',
    phpTotalCentavos: -1, isApsCreator: true, creatorApprovalFree: true}), RangeError);
});
