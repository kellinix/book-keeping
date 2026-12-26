import { moneyPence, validDate } from "./bookkeeping";

export const MTD_RULES = {
  version: "2026-10-09",
  verifiedOn: "2026-10-09",
  source:
    "https://www.gov.uk/guidance/find-out-if-and-when-you-need-to-use-making-tax-digital-for-income-tax",
  rollouts: [
    { returnYear: "2024-25", thresholdPence: 5000000, starts: "2026-04-06" },
    { returnYear: "2025-26", thresholdPence: 3000000, starts: "2027-04-06" },
    { returnYear: "2026-27", thresholdPence: 2000000, starts: "2028-04-06" },
  ],
};

export function screenMtd(input: {
  workType: string;
  returnYear: string;
  incomes: unknown[];
  needsVerification?: boolean;
  alreadyRequired?: boolean;
}) {
  if (input.workType === "limited_company")
    return {
      status: "outside_scope",
      message:
        "Limited-company income is outside Income Tax MTD. Personal self-employment or property income must be assessed separately.",
    };
  if (input.alreadyRequired)
    return {
      status: "verify",
      message:
        "This screen cannot decide whether you may leave MTD. Confirm continuing obligations with HMRC.",
    };
  if (input.needsVerification)
    return {
      status: "verify",
      message:
        "Check exemptions, residence, joint property and other special circumstances with HMRC. This screening result cannot determine your obligations.",
    };
  const rule = MTD_RULES.rollouts.find(
    (r) => r.returnYear === input.returnYear
  );
  if (
    !rule ||
    !input.incomes.length ||
    input.incomes.some((v) => v === "" || v == null)
  )
    return {
      status: "incomplete",
      message:
        "Provide gross income for every relevant self-employment and property source from the selected tax return.",
    };
  let total = 0n;
  try {
    for (const value of input.incomes) {
      const amount = moneyPence(value);
      if (amount < 0) throw new Error();
      total += BigInt(amount);
    }
  } catch {
    return {
      status: "incomplete",
      message:
        "Enter non-negative gross amounts with up to two decimal places.",
    };
  }
  const above = total > BigInt(rule.thresholdPence);
  return {
    status: above ? "above_threshold" : "not_above_threshold",
    starts: rule.starts,
    message: `Combined gross qualifying income for ${rule.returnYear}: £${(
      total / 100n
    ).toString()}.${(total % 100n).toString().padStart(2, "0")}. ${
      above
        ? `Above this rollout threshold; expected start ${rule.starts}, subject to eligibility and exemptions.`
        : "Not above this rollout threshold. This does not remove any existing MTD obligation or assess other return years."
    } Confirm using HMRC’s checker.`,
  };
}

export function preparationPeriods(
  startYear: number,
  election: "calendar" | "tax_year"
) {
  if (!Number.isInteger(startYear) || startYear < 2026 || startYear > 2100)
    throw new Error("Unsupported tax year");
  const y = startYear;
  const start = election === "calendar" ? `${y}-04-01` : `${y}-04-06`;
  const ends =
    election === "calendar"
      ? [`${y}-06-30`, `${y}-09-30`, `${y}-12-31`, `${y + 1}-03-31`]
      : [`${y}-07-05`, `${y}-10-05`, `${y + 1}-01-05`, `${y + 1}-04-05`];
  return ends.map((end, i) => ({
    quarter: i + 1,
    start,
    end,
    due: [`${y}-08-07`, `${y}-11-07`, `${y + 1}-02-07`, `${y + 1}-05-07`][i],
  }));
}

export function taxYearBounds(startYear: number) {
  const start = `${startYear}-04-06`,
    end = `${startYear + 1}-04-05`;
  if (!validDate(start) || !validDate(end)) throw new Error("Invalid year");
  return { start, end };
}
