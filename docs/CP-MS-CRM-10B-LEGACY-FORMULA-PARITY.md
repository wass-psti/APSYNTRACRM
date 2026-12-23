# CP-MS-CRM-10B — Legacy Formula Mapping, Cross-Currency Parity and Production Runtime Acceptance

## Authority and scope

The user-supplied Material Sourcing formulas are the authoritative business rules. The earlier mrh-pricing-v1 implementation differed from those formulas in its shipping conversion, landed-cost input, and rounding stages. This change corrects the existing calculator in place; it does not introduce a second pricing engine or change the formula version.

The formula identity is:

- formulaVersion: mrh-pricing-v1 (retained)
- formulaContract: legacy-material-sourcing-v1 (new explicit contract identity)

## Fourteen legacy-to-CRM field mappings

| # | Legacy field | APSYNTRA CRM field | Calculation/input key |
|---:|---|---|---|
| 1 | Source Type | Source type | source |
| 2 | Quantity | Qty | quantity |
| 3 | Selling VAT-EX/Unit | Selling VAT-ex/unit | selling |
| 4 | Buying Price | Buying price | buyingPrice |
| 5 | Currency | Currency | currency |
| 6 | PHP Equivalent | PHP equiv | php |
| 7 | Stored USD Rate | Stored USD rate | usd |
| 8 | Stored EUR Rate | Stored EUR rate | eur |
| 9 | Shipping/Unit | Shipping/unit | shipping |
| 10 | Ship. Cur | Ship. cur | shipCurrency |
| 11 | Ship. PHP/Unit | Ship. PHP/unit | shipPhp |
| 12 | Landed Cost | Landed cost | landed |
| 13 | Total Landed | Total landed | totalLanded |
| 14 | Total Selling VAT-IN | Total selling VAT-in | vatIn |

The manually stored Selling Price (VAT-EX) remains a separate legacy value. It is not overwritten or used as an input to the calculator.

## Authoritative formulas

FX(Currency) and FX(Ship. Cur) are independent selectors. Each selects the stored USD/PHP rate for USD or EUR/PHP rate for EUR. PHP is a pass-through and is not rounded.

1. **PHP Equivalent**

   - PHP: Buying Price unchanged.
   - USD/EUR: ROUND(Buying Price × FX(Currency), 2)

2. **Ship. PHP/Unit**

   - PHP: Shipping Cost unchanged.
   - USD/EUR: ROUND(Shipping Cost × FX(Ship. Cur), 2)

   The shipping conversion is controlled by the separate Ship. Cur dropdown, not the main buying Currency field.

3. **Landed Cost**

   PHP Equivalent + Ship. PHP/Unit

4. **Total Landed**

   Quantity × Landed Cost

5. **Selling VAT-EX/Unit**

   - Local: Landed Cost × 1.30
   - Import: Landed Cost × 1.30 × 1.30

   The Import calculation retains the two sequential 1.30 multiplications (a 1.69 total factor).

6. **Total Selling VAT-IN**

   Quantity × unrounded Selling VAT-EX/Unit × 1.12

Only non-PHP conversions for PHP Equivalent and Ship. PHP/Unit are rounded to two decimal places, using the supplied legacy conversion rule (Math.round(value * 100) / 100). PHP-denominated input amounts pass through unchanged. Landed Cost, Total Landed, Selling VAT-EX/Unit and Total Selling VAT-IN retain exact decimal precision. VAT-inclusive totals use the unrounded selling price. The interface formats currency for readability without coercing calculation values through JavaScript floating-point arithmetic.

Both stored FX rates remain required under the established paired-rate contract. The selected immutable FX snapshot remains the source of rates for each saved pricing version.

## Historical version preservation

The production migration replaces only the existing private calculator and its pricing input-state function. It does not update or delete any material, pricing-version, FX-snapshot, manual selling-price or procurement row.

The new formulaContract is included in the pricing input-state identity. Consequently:

- Existing immutable mrh-pricing-v1 records remain unchanged.
- Previous records without the new contract marker are classified as stale against the current formula contract.
- A subsequent explicit pricing save creates a new immutable version instead of replaying a previous calculation under the wrong formula.
- Historical reads continue to return the original stored calculation and FX provenance.

No table, public RPC, role, permission, RLS policy, supplier, RFQ, quotation or purchase-order contract is added or changed.

## Verification

The CP-MS-CRM-10B workflow verifies:

- All 14 field mappings.
- Local and Import markup, including sequential Import multiplication.
- PHP, USD and EUR buying currencies.
- All nine buying-currency / Ship. Cur combinations.
- Buying conversion uses Currency; shipping conversion independently uses Ship. Cur.
- Landed Cost adds the converted PHP Equivalent and Ship. PHP/Unit values.
- Half-up rounding for the two explicitly rounded formulas.
- Unrounded Total Landed, Selling VAT-EX and Total Selling VAT-IN outputs.
- 81 SQL reference combinations and 23 edge cases, with PostgreSQL-to-browser exact parity.
- Immutable pre-10B history retention and a new contract-bound pricing version.
- Atomic save, stale-input rejection, FX snapshot readback, board projection and selected-quotation pricing regression.
- Migration source-manifest integrity and application of the function-only migration to disposable PostgreSQL.

The production migration contains function definitions and comments only. No production material rows are automatically recalculated or modified. No training, retraining, gradient descent, backpropagation or model-parameter update code or dependencies are introduced.
