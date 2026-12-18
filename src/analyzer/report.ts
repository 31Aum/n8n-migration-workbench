import { evaluateStepFinding } from "./rules.js";
import { calculateTco3Way } from "./tco-3way.js";
import {
  ConnectorRuleset,
  MigrationReport,
  ParsedWorkflow,
  ReportSummary,
  RiskFlag,
  StepFinding,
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
  // Normalize penalty relative to workflow size so large workflows aren't unfairly zeroed
  const normalizedPenalty =
    totalSteps > 0 ? Math.round((penalty / Math.max(1, totalSteps / 4))) : 0;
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
  const totalMakeOps = workflows.reduce((sum, wf) => sum + wf.steps.length, 0);
  const hasLoops = workflows.some((wf) => wf.loopCount > 0);

  const tco = calculateTco3Way({
    zapierBillableSteps: Math.max(1, totalBillableZapierSteps),
    makeBillableOps: Math.max(1, totalMakeOps),
    avgLoopItems: hasLoops ? 5 : 1,
    ...tcoOverrides,
  });

  return {
    generatedAt: new Date().toISOString(),
    rulesetVersion: ruleset.version,
    zeroTrustMode: true,
    workflows,
    findings,
    summary: computeSummary(workflows, findings),
    tco,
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
  lines.push("");

  lines.push("## Risk Flag Summary");
  lines.push("");
  lines.push("| Risk Flag | Count |");
  lines.push("|---|---:|");
  for (const flag of ALL_FLAGS) {
    lines.push(`| \`${flag}\` | ${report.summary.flagCounts[flag]} |`);
  }
  lines.push("");

  lines.push("## Step-by-Step Parity & Risk Findings");
  lines.push("");
  lines.push("| # | Workflow | Step | n8n Equivalent | Parity | Flags |");
  lines.push("|---:|---|---|---|---|---|");
  for (const f of report.findings) {
    const flagsStr =
      f.flags.length > 0 ? f.flags.map((x) => `\`${x}\``).join(", ") : "none";
    lines.push(
      `| ${f.stepIndex} | ${f.workflowName} | ${f.stepTitle} | \`${f.n8nEquivalent}\` | ${f.parity} | ${flagsStr} |`
    );
  }
  lines.push("");

  lines.push("## Honest 3-Way TCO Comparison");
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

  return lines.join("\n");
}
