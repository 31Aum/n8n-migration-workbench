import { generateCutoverChecklist } from "./checklist.js";
import { evaluateStepFinding } from "./rules.js";
import { calculateTco3Way, round2 } from "./tco-3way.js";
import {
  ConnectorRuleset,
  EffortBreakdown,
  EffortEstimate,
  MigrationReport,
  ParsedWorkflow,
  ReportSummary,
  RiskFlag,
  StepFinding,
  TcoComparison,
  TcoInput,
} from "./types.js";

const ALL_FLAGS: RiskFlag[] = [
  "oauth_review_gate",
  "polling_only_trap",
  "pagination_risk",
  "rate_limit_429_risk",
  "http_fallback_required",
  "idempotency_required",
];

function computeSummary(
  workflows: ParsedWorkflow[],
  findings: StepFinding[]
): ReportSummary {
  const flagCounts: Record<RiskFlag, number> = {
    oauth_review_gate: 0,
    polling_only_trap: 0,
    pagination_risk: 0,
    rate_limit_429_risk: 0,
    http_fallback_required: 0,
    idempotency_required: 0,
  };

  const unknownSet = new Set<string>();
  let penalty = 0;

  for (const finding of findings) {
    if (!finding.matchedConnectorId && finding.appRaw) {
      unknownSet.add(finding.appRaw);
      penalty += 8;
    }
    for (const flag of finding.flags) {
      flagCounts[flag] += 1;
      if (flag === "oauth_review_gate" || flag === "idempotency_required") {
        penalty += 6;
      } else {
        penalty += 3;
      }
    }
  }

  const totalSteps = findings.length;
  const normalizedPenalty =
    totalSteps > 0 ? Math.round(penalty / Math.max(1, totalSteps / 4)) : 0;
  const readinessScore = Math.max(15, Math.min(100, 100 - normalizedPenalty));

  let readinessGrade: "A" | "B" | "C" | "D" = "A";
  if (readinessScore < 55) readinessGrade = "D";
  else if (readinessScore < 72) readinessGrade = "C";
  else if (readinessScore < 88) readinessGrade = "B";

  return {
    totalWorkflows: workflows.length,
    totalSteps,
    readinessScore,
    readinessGrade,
    flagCounts,
    unknownConnectors: Array.from(unknownSet),
    hasOAuthBlocker: flagCounts.oauth_review_gate > 0,
    hasIdempotencyRisk: flagCounts.idempotency_required > 0,
  };
}

export function calculateEffortAndPayback(
  workflows: ParsedWorkflow[],
  findings: StepFinding[],
  tco: TcoComparison,
  agencyHourlyRateUsd = 100
): EffortEstimate {
  const rate = Math.max(1, agencyHourlyRateUsd);
  const breakdown: EffortBreakdown = {
    baseStepsHours: 0,
    oauthGateHours: 0,
    webhookTlsHours: 0,
    refactorHours: 0,
    httpFallbackHours: 0,
  };

  let estimatedHours = 0;
  for (const f of findings) {
    estimatedHours += f.effortHours;
    breakdown.baseStepsHours += 0.5;
    if (f.flags.includes("oauth_review_gate")) breakdown.oauthGateHours += 0.5;
    if (
      (f.role === "trigger" && !f.flags.includes("polling_only_trap")) ||
      f.matchedConnectorId === "webhooks"
    ) {
      breakdown.webhookTlsHours += 1.0;
    }
    if (
      f.role === "router" ||
      f.role === "loop" ||
      /\b(code|javascript|python|formatter)\b/i.test(
        `${f.appRaw} ${f.stepTitle}`
      )
    ) {
      breakdown.refactorHours += 1.5;
    }
    if (f.flags.includes("http_fallback_required") || f.parity === "http_only") {
      breakdown.httpFallbackHours += 2.5;
    }
  }

  estimatedHours = round2(estimatedHours);
  breakdown.baseStepsHours = round2(breakdown.baseStepsHours);
  breakdown.oauthGateHours = round2(breakdown.oauthGateHours);
  breakdown.webhookTlsHours = round2(breakdown.webhookTlsHours);
  breakdown.refactorHours = round2(breakdown.refactorHours);
  breakdown.httpFallbackHours = round2(breakdown.httpFallbackHours);

  const estimatedMigrationCostUsd = round2(estimatedHours * rate);
  const monthlySavingsVsZapierUsd = round2(tco.annualSavingsVsZapierUsd / 12);
  const monthlySavingsVsMakeUsd = round2(tco.annualSavingsVsMakeUsd / 12);

  const baselinePlatform: "zapier" | "make" = workflows.some(
    (w) => w.platform === "make"
  )
    ? "make"
    : "zapier";
  const monthlySavingsVsBaselineUsd =
    baselinePlatform === "make"
      ? monthlySavingsVsMakeUsd
      : monthlySavingsVsZapierUsd;

  const paybackMonthsVsZapier =
    monthlySavingsVsZapierUsd > 0
      ? round2(estimatedMigrationCostUsd / monthlySavingsVsZapierUsd)
      : null;
  const paybackMonthsVsMake =
    monthlySavingsVsMakeUsd > 0
      ? round2(estimatedMigrationCostUsd / monthlySavingsVsMakeUsd)
      : null;
  const paybackMonths =
    baselinePlatform === "make" ? paybackMonthsVsMake : paybackMonthsVsZapier;

  return {
    agencyHourlyRateUsd: rate,
    estimatedHours,
    estimatedMigrationCostUsd,
    baselinePlatform,
    monthlySavingsVsBaselineUsd,
    paybackMonths,
    paybackMonthsVsZapier,
    paybackMonthsVsMake,
    breakdown,
  };
}

export function buildMigrationReport(
  workflows: ParsedWorkflow[],
  ruleset: ConnectorRuleset,
  tcoOverrides?: Partial<TcoInput>
): MigrationReport {
  const findings: StepFinding[] = [];
  for (const wf of workflows) {
    for (const step of wf.steps) {
      findings.push(evaluateStepFinding(wf.id, wf.name, step, ruleset));
    }
  }

  const totalBillableZapierSteps = workflows.reduce(
    (sum, wf) => sum + wf.steps.filter((s) => s.isBillableTask).length,
    0
  );
  const totalMakeCredits = workflows.reduce(
    (sum, wf) =>
      sum +
      wf.steps.filter((s) => s.role !== "router" && s.role !== "filter" && s.isBillableTask)
        .length,
    0
  );
  const hasLoops = workflows.some((wf) => wf.loopCount > 0);

  const tco = calculateTco3Way({
    zapierBillableSteps: Math.max(1, totalBillableZapierSteps),
    makeBillableOps: Math.max(1, totalMakeCredits),
    avgLoopItems: hasLoops ? 5 : 1,
    ...tcoOverrides,
  });

  const effort = calculateEffortAndPayback(
    workflows,
    findings,
    tco,
    tcoOverrides?.agencyHourlyRateUsd ?? tco.input.agencyHourlyRateUsd ?? 100
  );
  const cutoverChecklist = generateCutoverChecklist(workflows, findings);

  return {
    generatedAt: new Date().toISOString(),
    rulesetVersion: ruleset.version,
    zeroTrustMode: true,
    workflows,
    findings,
    summary: computeSummary(workflows, findings),
    tco,
    effort,
    cutoverChecklist,
  };
}

export function formatReportMarkdown(report: MigrationReport): string {
  const lines: string[] = [];
  lines.push("# n8n Migration Readiness & 3-Way TCO Report");
  lines.push("");
  lines.push(
    `- **Generated:** ${report.generatedAt} (100% Local / Zero-Trust Mode)`
  );
  lines.push(`- **Ruleset Version:** ${report.rulesetVersion}`);
  lines.push(
    `- **Readiness Score:** ${report.summary.readinessScore}/100 (Grade ${report.summary.readinessGrade})`
  );
  lines.push(
    `- **Scope:** ${report.summary.totalWorkflows} workflow(s), ${report.summary.totalSteps} step(s)`
  );
  lines.push(
    `- **Migration Effort & Payback:** ${report.effort.estimatedHours}h ($${report.effort.estimatedMigrationCostUsd.toFixed(2)} @ $${report.effort.agencyHourlyRateUsd}/hr) — ${report.effort.paybackMonths !== null ? `${report.effort.paybackMonths} months payback vs. ${report.effort.baselinePlatform}` : "No monthly savings payback at current volume"}`
  );
  lines.push("");

  lines.push("## Risk Flag Summary");
  lines.push("");
  lines.push("| Risk Flag | Count |");
  lines.push("|---|---:|");
  for (const flag of ALL_FLAGS) {
    lines.push(`| \`${flag}\` | ${report.summary.flagCounts[flag]} |`);
  }
  lines.push("");

  lines.push("## Step-by-Step Parity & Effort Findings");
  lines.push("");
  lines.push("| # | Workflow | Step | n8n Equivalent | Parity | Effort | Flags |");
  lines.push("|---:|---|---|---|---|---:|---|");
  for (const f of report.findings) {
    const flagsStr =
      f.flags.length > 0 ? f.flags.map((x) => `\`${x}\``).join(", ") : "none";
    lines.push(
      `| ${f.stepIndex} | ${f.workflowName} | ${f.stepTitle} | \`${f.n8nEquivalent}\` | ${f.parity} | ${f.effortHours}h | ${flagsStr} |`
    );
  }
  lines.push("");

  lines.push("## Honest 3-Way TCO Comparison (Dec 2026 Pricing)");
  lines.push("");
  lines.push(
    `> **Recommendation:** **${report.tco.recommendedOption === "n8n_cloud" ? "n8n Cloud" : "Self-Hosted BYOC"}** — ${report.tco.recommendationReason}`
  );
  lines.push("");
  lines.push(
    "| Platform | Tier | Monthly Units | Infra / Plan ($/mo) | Ops Overhead ($/mo) | Total ($/mo) | 12-Month TCO |"
  );
  lines.push("|---|---|---:|---:|---:|---:|---:|");
  for (const est of report.tco.estimates) {
    lines.push(
      `| ${est.label} | ${est.tierName} | ${est.billableUnitsPerMonth.toLocaleString()} ${est.unitLabel} | $${est.monthlyInfraOrPlanUsd.toFixed(2)} | $${est.monthlyOpsOverheadUsd.toFixed(2)} | $${est.monthlyTotalUsd.toFixed(2)} | $${est.annualTotalUsd.toFixed(2)} |`
    );
  }
  lines.push("");
  lines.push(
    `- **Estimated 12-Month Savings vs. Zapier:** $${report.tco.annualSavingsVsZapierUsd.toFixed(2)}`
  );
  lines.push(
    `- **Estimated 12-Month Savings vs. Make.com:** $${report.tco.annualSavingsVsMakeUsd.toFixed(2)}`
  );
  lines.push("");

  lines.push("## Cutover & Webhook Checklist");
  lines.push("");
  for (const item of report.cutoverChecklist) {
    const status = item.triggered ? "TRIGGERED" : "STANDARD";
    lines.push(`- [ ] **[${status}] ${item.title}** — ${item.verificationStep}`);
  }
  lines.push("");

  return lines.join("\n");
}
