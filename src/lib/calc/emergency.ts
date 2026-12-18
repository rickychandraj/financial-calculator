import type { Status } from "./submission.ts";

export type EmergencyInput = {
    status: Status;
    income: number;
    expense: number;
    dependents: number;
    kids?: number;
    partnerIncome?: number;
    partnerDependents?: number;
};

/**
 * Emergency fund range (min and max), using Mama BerUANG's rules.
 * Divorced and widowed follow the married rules with no partner income.
 */
export function emergencyFundRange(input: EmergencyInput): { min: number; max: number } {
    const { status, expense, dependents } = input;
    const hasPartner = status === "married";
    const income = input.income + (hasPartner ? input.partnerIncome ?? 0 : 0);
    const supportsOthers = dependents > 0 || (hasPartner && (input.partnerDependents ?? 0) > 0);

    if (status === "single") {
        return dependents > 0
            ? { min: income * 3, max: income * 6 }
            : { min: expense * 3, max: income * 3 };
    }

    if ((input.kids ?? 0) > 0) {
        return supportsOthers
            ? { min: income * 9, max: income * 12 }
            : { min: income * 6, max: income * 9 };
    }

    // Married without kids, supporting others: 6x to 9x income (slide D, approved 2026-12-18).
    return supportsOthers
        ? { min: income * 6, max: income * 9 }
        : { min: expense * 6, max: income * 6 };
}
