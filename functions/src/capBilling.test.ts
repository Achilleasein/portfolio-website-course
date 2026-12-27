import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNotification, shouldDisableBilling } from "./capBilling";

const n = (costAmount: number, budgetAmount = 50) => ({ costAmount, budgetAmount, currencyCode: "CZK" });

test("keeps billing on below the budget", () => {
  assert.equal(shouldDisableBilling(n(0)), false);
  assert.equal(shouldDisableBilling(n(49.99)), false);
});

test("disables billing at or above the budget", () => {
  assert.equal(shouldDisableBilling(n(50)), true);
  assert.equal(shouldDisableBilling(n(120.5)), true);
});

test("never disables on nonsense budgets", () => {
  assert.equal(shouldDisableBilling(n(10, 0)), false);
  assert.equal(shouldDisableBilling(n(NaN)), false);
});

test("parses a real-shaped budget notification", () => {
  const parsed = parseNotification({
    budgetDisplayName: "Portfolio hard cap",
    alertThresholdExceeded: 1.0,
    costAmount: 51.2,
    costIntervalStart: "2026-11-01T07:00:00Z",
    budgetAmount: 50,
    budgetAmountType: "SPECIFIED_AMOUNT",
    currencyCode: "CZK",
  });
  assert.deepEqual(parsed, {
    budgetDisplayName: "Portfolio hard cap",
    costAmount: 51.2,
    budgetAmount: 50,
    currencyCode: "CZK",
    costIntervalStart: "2026-11-01T07:00:00Z",
  });
  assert.equal(shouldDisableBilling(parsed!), true);
});

test("rejects malformed notifications", () => {
  assert.equal(parseNotification(undefined), undefined);
  assert.equal(parseNotification({ costAmount: "abc", budgetAmount: 50 }), undefined);
});
