import { test } from "node:test";
import assert from "node:assert/strict";
import { emergencyFundRange } from "./emergency.ts";

const base = { income: 10_000_000, expense: 5_000_000 };

test("single: unchanged rules", () => {
    assert.deepEqual(emergencyFundRange({ ...base, status: "single", dependents: 0 }), { min: 15_000_000, max: 30_000_000 });
    assert.deepEqual(emergencyFundRange({ ...base, status: "single", dependents: 2 }), { min: 30_000_000, max: 60_000_000 });
});

test("married: unchanged rules, partner income counted", () => {
    const married = { ...base, status: "married" as const, partnerIncome: 8_000_000 };
    assert.deepEqual(emergencyFundRange({ ...married, dependents: 1, kids: 2 }), { min: 162_000_000, max: 216_000_000 });
    assert.deepEqual(emergencyFundRange({ ...married, dependents: 0, kids: 2, partnerDependents: 1 }), { min: 162_000_000, max: 216_000_000 });
    assert.deepEqual(emergencyFundRange({ ...married, dependents: 0, kids: 2 }), { min: 108_000_000, max: 162_000_000 });
    assert.deepEqual(emergencyFundRange({ ...married, dependents: 1, kids: 0 }), { min: 108_000_000, max: 162_000_000 });
    assert.deepEqual(emergencyFundRange({ ...married, dependents: 0, kids: 0 }), { min: 30_000_000, max: 108_000_000 });
});

for (const status of ["divorced", "widowed"] as const) {
    test(`${status}: follows the married rules on own income only`, () => {
        assert.deepEqual(emergencyFundRange({ ...base, status, dependents: 1, kids: 2 }), { min: 90_000_000, max: 120_000_000 });
        assert.deepEqual(emergencyFundRange({ ...base, status, dependents: 0, kids: 2 }), { min: 60_000_000, max: 90_000_000 });
        assert.deepEqual(emergencyFundRange({ ...base, status, dependents: 1, kids: 0 }), { min: 60_000_000, max: 90_000_000 });
        assert.deepEqual(emergencyFundRange({ ...base, status, dependents: 0, kids: 0 }), { min: 30_000_000, max: 60_000_000 });
    });

    test(`${status}: a leftover partner answer is ignored`, () => {
        const range = emergencyFundRange({ ...base, status, dependents: 0, kids: 2, partnerIncome: 8_000_000, partnerDependents: 3 });
        assert.deepEqual(range, { min: 60_000_000, max: 90_000_000 });
    });
}
