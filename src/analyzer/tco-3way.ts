import { PlatformTcoEstimate, TcoComparison, TcoInput } from "./types.js";

interface PricingTier {
  limit: number;
  monthlyUsd: number;
  tierName: string;
}

const ZAPIER_TIERS: PricingTier[] = [
  { limit: 100, monthlyUsd: 0, tierName: "Free (100 tasks)" },
  { limit: 750, monthlyUsd: 29.99, tierName: "Professional (750 tasks)" },
  { limit: 2000, monthlyUsd: 73.5, tierName: "Professional (2k tasks)" },
  { limit: 5000, monthlyUsd: 103.5, tierName: "Team (5k tasks)" },
  { limit: 10000, monthlyUsd: 154.5, tierName: "Team (10k tasks)" },
  { limit: 25000, monthlyUsd: 298.5, tierName: "Team (25k tasks)" },
  { limit: 50000, monthlyUsd: 598.5, tierName: "Team (50k tasks)" },
  { limit: 100000, monthlyUsd: 1038.5, tierName: "Company (100k tasks)" },
];

const MAKE_TIERS: PricingTier[] = [
  { limit: 1000, monthlyUsd: 0, tierName: "Free (1k ops)" },
  { limit: 10000, monthlyUsd: 10.59, tierName: "Core (10k ops)" },
  { limit: 20000, monthlyUsd: 21.18, tierName: "Core (20k ops)" },
  { limit: 40000, monthlyUsd: 42.36, tierName: "Core (40k ops)" },
  { limit: 80000, monthlyUsd: 84.72, tierName: "Pro (80k ops)" },
  { limit: 150000, monthlyUsd: 158.85, tierName: "Teams (150k ops)" },
  { limit: 300000, monthlyUsd: 317.7, tierName: "Teams (300k ops)" },
];

const N8N_CLOUD_TIERS: PricingTier[] = [
  { limit: 2500, monthlyUsd: 26, tierName: "Starter (2.5k execs, €24)" },
  { limit: 10000, monthlyUsd: 65, tierName: "Pro (10k execs, €60)" },
  { limit: 50000, monthlyUsd: 130, tierName: "Pro 50k (50k execs, €120)" },
  { limit: 150000, monthlyUsd: 260, tierName: "Pro 150k (150k execs, €240)" },
];

function round2(value: number): number {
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
    monthlyUsd: round2(1038.5 + extraBlocks * 440),
    tierName: `Enterprise Est. (${monthlyTasks.toLocaleString()} tasks)`,
  };
}

function priceMake(monthlyOps: number): { monthlyUsd: number; tierName: string } {
  for (const tier of MAKE_TIERS) {
    if (monthlyOps <= tier.limit) {
      return { monthlyUsd: tier.monthlyUsd, tierName: tier.tierName };
    }
  }
  const blocks10k = Math.ceil(monthlyOps / 10000);
  return {
    monthlyUsd: round2(blocks10k * 10.59),
    tierName: `Teams Scale (${blocks10k * 10}k ops)`,
  };
}

function priceN8nCloud(monthlyExecutions: number): {
  monthlyUsd: number;
  tierName: string;
} {
  for (const tier of N8N_CLOUD_TIERS) {
    if (monthlyExecutions <= tier.limit) {
      return { monthlyUsd: tier.monthlyUsd, tierName: tier.tierName };
    }
  }
  return {
    monthlyUsd: 860,
    tierName: "Business (€800+)",
  };
}

export function normalizeTcoInput(partial?: Partial<TcoInput>): TcoInput {
  return {
    monthlyRuns: Math.max(1, Math.round(partial?.monthlyRuns ?? 2500)),
    zapierBillableSteps: Math.max(1, Math.round(partial?.zapierBillableSteps ?? 5)),
    makeBillableOps: Math.max(1, Math.round(partial?.makeBillableOps ?? 6)),
    avgLoopItems: Math.max(1, Math.round(partial?.avgLoopItems ?? 1)),
    hasComplianceNeed: Boolean(partial?.hasComplianceNeed ?? false),
    vpsMonthlyCostUsd: Math.max(0, partial?.vpsMonthlyCostUsd ?? 8),
    opsHourlyValueUsd: Math.max(0, partial?.opsHourlyValueUsd ?? 50),
    monthlyOpsHours: Math.max(0, partial?.monthlyOpsHours ?? 0.5),
  };
}

export function calculateTco3Way(partial?: Partial<TcoInput>): TcoComparison {
  const input = normalizeTcoInput(partial);

  const zapierTasks =
    input.monthlyRuns * input.zapierBillableSteps * input.avgLoopItems;
  const makeOps = input.monthlyRuns * input.makeBillableOps * input.avgLoopItems;
  const n8nExecutions = input.monthlyRuns;

  const zapierPrice = priceZapier(zapierTasks);
  const makePrice = priceMake(makeOps);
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
      label: "Zapier",
      tierName: zapierPrice.tierName,
      billableUnitsPerMonth: zapierTasks,
      unitLabel: "tasks/mo",
      monthlyInfraOrPlanUsd: zapierPrice.monthlyUsd,
      monthlyOpsOverheadUsd: 0,
      monthlyTotalUsd: zapierPrice.monthlyUsd,
      annualTotalUsd: round2(zapierPrice.monthlyUsd * 12),
      notes: `${input.zapierBillableSteps} billable steps x ${input.avgLoopItems} loop multiplier`,
    },
    {
      platform: "make",
      label: "Make.com",
      tierName: makePrice.tierName,
      billableUnitsPerMonth: makeOps,
      unitLabel: "ops/mo",
      monthlyInfraOrPlanUsd: makePrice.monthlyUsd,
      monthlyOpsOverheadUsd: 0,
      monthlyTotalUsd: makePrice.monthlyUsd,
      annualTotalUsd: round2(makePrice.monthlyUsd * 12),
      notes: `${input.makeBillableOps} module ops x ${input.avgLoopItems} loop multiplier`,
    },
    {
      platform: "n8n_cloud",
      label: "n8n Cloud",
      tierName: n8nCloudPrice.tierName,
      billableUnitsPerMonth: n8nExecutions,
      unitLabel: "executions/mo",
      monthlyInfraOrPlanUsd: n8nCloudPrice.monthlyUsd,
      monthlyOpsOverheadUsd: 0,
      monthlyTotalUsd: n8nCloudPrice.monthlyUsd,
      annualTotalUsd: round2(n8nCloudPrice.monthlyUsd * 12),
      notes: "Bills per workflow execution (steps & loops do not multiply cost); managed OAuth & upgrades",
    },
    {
      platform: "self_hosted_byoc",
      label: "Self-Hosted BYOC (n8n CE)",
      tierName: `Hetzner/DO VPS ($${input.vpsMonthlyCostUsd}/mo) + Backups ($${backupStorageUsd}/mo)`,
      billableUnitsPerMonth: n8nExecutions,
      unitLabel: "executions/mo",
      monthlyInfraOrPlanUsd: byocInfraUsd,
      monthlyOpsOverheadUsd: byocOpsOverheadUsd,
      monthlyTotalUsd: byocTotalMonthlyUsd,
      annualTotalUsd: round2(byocTotalMonthlyUsd * 12),
      notes: `Includes $${byocOpsOverheadUsd}/mo (${input.monthlyOpsHours}h @ $${input.opsHourlyValueUsd}/h) for upgrades, TLS & CVE patching`,
    },
  ];

  // Honest recommendation logic
  let recommendedOption: "n8n_cloud" | "self_hosted_byoc";
  let recommendationReason: string;

  if (input.hasComplianceNeed) {
    recommendedOption = "self_hosted_byoc";
    recommendationReason =
      "Compliance / data residency flag is enabled: Self-Hosted BYOC in a client-owned VPC keeps PII and credentials off multi-tenant SaaS clouds while remaining SUL-compliant.";
  } else if (
    n8nCloudPrice.monthlyUsd <= byocTotalMonthlyUsd ||
    (n8nExecutions <= 10000 && n8nCloudPrice.monthlyUsd - byocInfraUsd < 30)
  ) {
    recommendedOption = "n8n_cloud";
    recommendationReason =
      `Honest ROI Check: At ${n8nExecutions.toLocaleString()} executions/mo with zero compliance residency requirement, n8n Cloud (${n8nCloudPrice.tierName} at $${n8nCloudPrice.monthlyUsd}/mo) beats Self-Hosted BYOC ($${byocInfraUsd}/mo infra + $${byocOpsOverheadUsd}/mo ops maintenance = $${byocTotalMonthlyUsd}/mo) and includes managed OAuth credentials + zero CVE patching burden.`;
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
    recommendationReason,
    annualSavingsVsZapierUsd: round2((zapierPrice.monthlyUsd - chosenMonthly) * 12),
    annualSavingsVsMakeUsd: round2((makePrice.monthlyUsd - chosenMonthly) * 12),
  };
}
