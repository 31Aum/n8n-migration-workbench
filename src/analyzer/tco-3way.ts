import { PlatformTcoEstimate, TcoComparison, TcoInput } from "./types.js";

interface PricingTier {
  limit: number;
  monthlyUsd: number;
  tierName: string;
}

// Verified December 2026 annual-equivalent tiers
const ZAPIER_TIERS: PricingTier[] = [
  { limit: 100, monthlyUsd: 0, tierName: "Free (100 tasks)" },
  { limit: 750, monthlyUsd: 19.99, tierName: "Professional (750 tasks)" },
  { limit: 2000, monthlyUsd: 49, tierName: "Professional (2k tasks)" },
  { limit: 5000, monthlyUsd: 89, tierName: "Professional (5k tasks)" },
  { limit: 10000, monthlyUsd: 129, tierName: "Professional (10k tasks)" },
  { limit: 20000, monthlyUsd: 189, tierName: "Professional (20k tasks)" },
  { limit: 50000, monthlyUsd: 289, tierName: "Professional (50k tasks)" },
  { limit: 100000, monthlyUsd: 489, tierName: "Professional (100k tasks)" },
];

const MAKE_TIERS: PricingTier[] = [
  { limit: 1000, monthlyUsd: 0, tierName: "Free (1k credits)" },
  { limit: 10000, monthlyUsd: 12, tierName: "Core (10k credits)" },
  { limit: 20000, monthlyUsd: 21, tierName: "Core (20k credits)" },
  { limit: 40000, monthlyUsd: 38, tierName: "Core (40k credits)" },
  { limit: 80000, monthlyUsd: 72, tierName: "Core (80k credits)" },
  { limit: 150000, monthlyUsd: 129, tierName: "Core (150k credits)" },
  { limit: 300000, monthlyUsd: 237, tierName: "Core (300k credits)" },
];

// Hard self-serve Cloud ceiling at 50,000 executions/mo
const N8N_CLOUD_TIERS: PricingTier[] = [
  { limit: 2500, monthlyUsd: 20, tierName: "Starter (2.5k execs)" },
  { limit: 10000, monthlyUsd: 50, tierName: "Pro 10k (10k execs)" },
  { limit: 50000, monthlyUsd: 120, tierName: "Pro 50k (50k execs)" },
];

const N8N_CLOUD_MAX_EXECS = 50000;

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function priceZapier(monthlyTasks: number): { monthlyUsd: number; tierName: string } {
  for (const tier of ZAPIER_TIERS) {
    if (monthlyTasks <= tier.limit) {
      return { monthlyUsd: tier.monthlyUsd, tierName: tier.tierName };
    }
  }
  const extraBlocks = Math.ceil((monthlyTasks - 100000) / 50000);
  return {
    monthlyUsd: round2(489 + extraBlocks * 200),
    tierName: `Enterprise Est. (${monthlyTasks.toLocaleString()} tasks)`,
  };
}

function priceMake(monthlyCredits: number): { monthlyUsd: number; tierName: string } {
  for (const tier of MAKE_TIERS) {
    if (monthlyCredits <= tier.limit) {
      return { monthlyUsd: tier.monthlyUsd, tierName: tier.tierName };
    }
  }
  const extraBlocks = Math.ceil((monthlyCredits - 300000) / 100000);
  return {
    monthlyUsd: round2(237 + extraBlocks * 79),
    tierName: `Core Scale (${Math.ceil(monthlyCredits / 1000)}k credits)`,
  };
}

function priceN8nCloud(monthlyExecutions: number): {
  monthlyUsd: number;
  tierName: string;
  ceilingExceeded: boolean;
} {
  for (const tier of N8N_CLOUD_TIERS) {
    if (monthlyExecutions <= tier.limit) {
      return {
        monthlyUsd: tier.monthlyUsd,
        tierName: tier.tierName,
        ceilingExceeded: false,
      };
    }
  }
  const extraBlocks = Math.ceil((monthlyExecutions - N8N_CLOUD_MAX_EXECS) / 50000);
  return {
    monthlyUsd: round2(120 + extraBlocks * 150),
    tierName: "Enterprise (>50k Cloud ceiling)",
    ceilingExceeded: true,
  };
}

export function normalizeTcoInput(partial?: Partial<TcoInput>): TcoInput {
  return {
    monthlyRuns: Math.max(1, Math.round(partial?.monthlyRuns ?? 2500)),
    zapierBillableSteps: Math.max(1, Math.round(partial?.zapierBillableSteps ?? 5)),
    makeBillableOps: Math.max(1, Math.round(partial?.makeBillableOps ?? 5)),
    avgLoopItems: Math.max(1, Math.round(partial?.avgLoopItems ?? 1)),
    hasComplianceNeed: Boolean(partial?.hasComplianceNeed ?? false),
    vpsMonthlyCostUsd: Math.max(0, partial?.vpsMonthlyCostUsd ?? 8),
    opsHourlyValueUsd: Math.max(0, partial?.opsHourlyValueUsd ?? 50),
    monthlyOpsHours: Math.max(0, partial?.monthlyOpsHours ?? 0.5),
    agencyHourlyRateUsd: Math.max(1, partial?.agencyHourlyRateUsd ?? 100),
  };
}

export function calculateTco3Way(partial?: Partial<TcoInput>): TcoComparison {
  const input = normalizeTcoInput(partial);

  const zapierTasks =
    input.monthlyRuns * input.zapierBillableSteps * input.avgLoopItems;
  const makeCredits = input.monthlyRuns * input.makeBillableOps * input.avgLoopItems;
  const n8nExecutions = input.monthlyRuns;

  const zapierPrice = priceZapier(zapierTasks);
  const makePrice = priceMake(makeCredits);
  const n8nCloudPrice = priceN8nCloud(n8nExecutions);

  const backupStorageUsd = 2;
  const byocInfraUsd = round2(input.vpsMonthlyCostUsd + backupStorageUsd);
  const byocOpsOverheadUsd = round2(
    input.monthlyOpsHours * input.opsHourlyValueUsd
  );
  const byocTotalMonthlyUsd = round2(byocInfraUsd + byocOpsOverheadUsd);

  const estimates: PlatformTcoEstimate[] = [
    {
      platform: "zapier",
      label: "Zapier Professional",
      tierName: zapierPrice.tierName,
      billableUnitsPerMonth: zapierTasks,
      unitLabel: "tasks/mo",
      monthlyInfraOrPlanUsd: zapierPrice.monthlyUsd,
      monthlyOpsOverheadUsd: 0,
      monthlyTotalUsd: zapierPrice.monthlyUsd,
      annualTotalUsd: round2(zapierPrice.monthlyUsd * 12),
      notes: `${input.zapierBillableSteps} billable steps x ${input.avgLoopItems} loop multiplier (Triggers, Filters, Paths & Formatter = 0 tasks)`,
    },
    {
      platform: "make",
      label: "Make.com Core",
      tierName: makePrice.tierName,
      billableUnitsPerMonth: makeCredits,
      unitLabel: "credits/mo",
      monthlyInfraOrPlanUsd: makePrice.monthlyUsd,
      monthlyOpsOverheadUsd: 0,
      monthlyTotalUsd: makePrice.monthlyUsd,
      annualTotalUsd: round2(makePrice.monthlyUsd * 12),
      notes: `${input.makeBillableOps} module credits x ${input.avgLoopItems} loop multiplier (Routers & Error Handlers = 0 credits)`,
    },
    {
      platform: "n8n_cloud",
      label: "n8n Cloud",
      tierName: n8nCloudPrice.tierName,
      billableUnitsPerMonth: n8nExecutions,
      unitLabel: "execs/mo",
      monthlyInfraOrPlanUsd: n8nCloudPrice.monthlyUsd,
      monthlyOpsOverheadUsd: 0,
      monthlyTotalUsd: n8nCloudPrice.monthlyUsd,
      annualTotalUsd: round2(n8nCloudPrice.monthlyUsd * 12),
      notes: n8nCloudPrice.ceilingExceeded
        ? "Exceeds 50k self-serve Cloud ceiling — requires Enterprise contract or Self-Hosted BYOC"
        : "Bills per execution (steps & loops do not multiply cost); managed OAuth & upgrades",
    },
    {
      platform: "self_hosted_byoc",
      label: "Self-Hosted BYOC",
      tierName: `VPS ($${input.vpsMonthlyCostUsd}/mo) + Backups ($${backupStorageUsd}/mo)`,
      billableUnitsPerMonth: n8nExecutions,
      unitLabel: "execs/mo",
      monthlyInfraOrPlanUsd: byocInfraUsd,
      monthlyOpsOverheadUsd: byocOpsOverheadUsd,
      monthlyTotalUsd: byocTotalMonthlyUsd,
      annualTotalUsd: round2(byocTotalMonthlyUsd * 12),
      notes: `Includes $${byocOpsOverheadUsd}/mo (${input.monthlyOpsHours}h @ $${input.opsHourlyValueUsd}/h) ops buffer for TLS, backups & CVE patching`,
    },
  ];

  // Honest recommendation logic
  const isLowVolumeUnder20k = zapierTasks < 20000 && makeCredits < 20000;
  const stayOnCurrentSuggested =
    !input.hasComplianceNeed &&
    isLowVolumeUnder20k &&
    Math.min(zapierPrice.monthlyUsd, makePrice.monthlyUsd) <= n8nCloudPrice.monthlyUsd;

  let recommendedOption: "n8n_cloud" | "self_hosted_byoc";
  let recommendationReason: string;

  if (input.hasComplianceNeed) {
    recommendedOption = "self_hosted_byoc";
    recommendationReason =
      "Compliance / data residency flag is enabled: Self-Hosted BYOC in a client-owned VPC keeps PII and credentials off multi-tenant SaaS clouds while remaining SUL-compliant.";
  } else if (n8nCloudPrice.ceilingExceeded) {
    recommendedOption = "self_hosted_byoc";
    recommendationReason =
      `At ${n8nExecutions.toLocaleString()} executions/mo, volume exceeds n8n Cloud's 50,000-execution self-serve ceiling (Pro 50k at $120/mo). Self-Hosted BYOC ($${byocTotalMonthlyUsd}/mo ops-adjusted) or n8n Enterprise is required.`;
  } else if (
    n8nCloudPrice.monthlyUsd <= byocTotalMonthlyUsd ||
    (n8nExecutions <= 10000 && n8nCloudPrice.monthlyUsd - byocInfraUsd < 30)
  ) {
    recommendedOption = "n8n_cloud";
    const stayCaveat = isLowVolumeUnder20k
      ? ` Note: Under 20k tasks/mo, staying on Make.com ($${makePrice.monthlyUsd}/mo) or Zapier ($${zapierPrice.monthlyUsd}/mo) can remain cheaper than migrating if your current bill is <= $${n8nCloudPrice.monthlyUsd}/mo and loops are minimal.`
      : "";
    recommendationReason =
      `Honest ROI Check: At ${n8nExecutions.toLocaleString()} executions/mo with zero compliance residency requirement, n8n Cloud (${n8nCloudPrice.tierName} at $${n8nCloudPrice.monthlyUsd}/mo) beats Self-Hosted BYOC ($${byocInfraUsd}/mo infra + $${byocOpsOverheadUsd}/mo ops buffer = $${byocTotalMonthlyUsd}/mo) with managed OAuth and zero CVE patching.${stayCaveat}`;
  } else {
    recommendedOption = "self_hosted_byoc";
    recommendationReason =
      `At ${n8nExecutions.toLocaleString()} executions/mo, n8n Cloud costs $${n8nCloudPrice.monthlyUsd}/mo vs. Self-Hosted BYOC at $${byocInfraUsd}/mo infra ($${byocTotalMonthlyUsd}/mo ops-adjusted), saving $${round2((n8nCloudPrice.monthlyUsd - byocTotalMonthlyUsd) * 12)}/yr over n8n Cloud.`;
  }

  const chosenMonthly =
    recommendedOption === "n8n_cloud"
      ? n8nCloudPrice.monthlyUsd
      : byocTotalMonthlyUsd;

  return {
    input,
    estimates,
    recommendedOption,
    cloudCeilingExceeded: n8nCloudPrice.ceilingExceeded,
    stayOnCurrentSuggested,
    recommendationReason,
    annualSavingsVsZapierUsd: round2((zapierPrice.monthlyUsd - chosenMonthly) * 12),
    annualSavingsVsMakeUsd: round2((makePrice.monthlyUsd - chosenMonthly) * 12),
  };
}
