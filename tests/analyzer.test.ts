import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  analyzeInput,
  calculateTco3Way,
  ConnectorRuleset,
  formatReportMarkdown,
  parseMakeBlueprint,
  parseZapierJson,
  parseZapierText,
} from "../src/analyzer/index.js";

function loadTestRuleset(): ConnectorRuleset {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const rulesPath = resolve(__dirname, "../../rules/connectors.json");
  return JSON.parse(readFileSync(rulesPath, "utf8")) as ConnectorRuleset;
}

function loadExample(name: string): string {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  return readFileSync(resolve(__dirname, "../../examples", name), "utf8");
}

test("parseZapierJson parses multi-step Zapier export and counts billable steps", () => {
  const raw = JSON.parse(loadExample("zapier-lead-to-crm-billing.json")) as unknown;
  const workflows = parseZapierJson(raw);

  assert.equal(workflows.length, 1);
  assert.equal(workflows[0].platform, "zapier");
  assert.equal(workflows[0].steps.length, 8);

  const billableCount = workflows[0].steps.filter((s) => s.isBillableTask).length;
  // Trigger (Typeform) and Filter are non-billable; 6 remaining steps are billable
  assert.equal(billableCount, 6);
  assert.equal(workflows[0].steps[5].role, "action");
});

test("parseZapierJson treats Triggers, Filters, Paths, and Formatter as 0 billable tasks", () => {
  const raw = {
    zaps: [
      {
        id: "zap-nonbillable-check",
        title: "Non-billable utilities",
        steps: [
          { id: 1, type_of: "read", app: "webhooks", action: "catch_hook" },
          { id: 2, type_of: "filter", app: "filter", action: "filter_continue" },
          { id: 3, type_of: "write", app: "formatter", action: "text_split" },
          { id: 4, type_of: "write", app: "paths", action: "branch_a" },
          { id: 5, type_of: "write", app: "slack", action: "send_channel_message" },
        ],
      },
    ],
  };

  const workflows = parseZapierJson(raw);
  const billableCount = workflows[0].steps.filter((s) => s.isBillableTask).length;
  assert.equal(billableCount, 1);
});

test("parseMakeBlueprint flattens nested router branches, counts loops, and excludes routers from billable credits", () => {
  const raw = JSON.parse(loadExample("make-ecommerce-sync.json")) as unknown;
  const workflows = parseMakeBlueprint(raw);

  assert.equal(workflows.length, 1);
  assert.equal(workflows[0].platform, "make");
  assert.equal(workflows[0].steps.length, 6);
  assert.equal(workflows[0].loopCount, 1);
  assert.equal(workflows[0].routerCount, 1);

  const billableCredits = workflows[0].steps.filter((s) => s.isBillableTask).length;
  // BasicRouter is 0 credits -> 5 billable modules out of 6
  assert.equal(billableCredits, 5);
});

test("parseZapierText handles pasted numbered step list fallback", () => {
  const text = loadExample("zapier-pasted-steps.txt");
  const workflows = parseZapierText(text);

  assert.equal(workflows.length, 1);
  assert.equal(workflows[0].platform, "zapier-text");
  assert.equal(workflows[0].steps.length, 6);
  assert.equal(workflows[0].steps[0].role, "trigger");
  assert.equal(workflows[0].steps[1].role, "filter");
  assert.equal(workflows[0].steps[3].role, "delay");
});

test("calculateTco3Way applies verified December 2026 pricing tiers across all platforms", () => {
  // 2,500 runs x 4 Zapier steps = 10,000 tasks ($129/mo)
  // 2,500 runs x 4 Make credits = 10,000 credits ($12/mo)
  // 2,500 execs n8n Cloud Starter = $20/mo
  const tco = calculateTco3Way({
    monthlyRuns: 2500,
    zapierBillableSteps: 4,
    makeBillableOps: 4,
    avgLoopItems: 1,
    hasComplianceNeed: false,
    vpsMonthlyCostUsd: 8,
  });

  const byPlatform = new Map(tco.estimates.map((e) => [e.platform, e]));
  assert.equal(byPlatform.get("zapier")?.monthlyInfraOrPlanUsd, 129);
  assert.equal(byPlatform.get("make")?.monthlyInfraOrPlanUsd, 12);
  assert.equal(byPlatform.get("n8n_cloud")?.monthlyInfraOrPlanUsd, 20);
  assert.equal(byPlatform.get("self_hosted_byoc")?.monthlyInfraOrPlanUsd, 10);
  assert.equal(byPlatform.get("self_hosted_byoc")?.monthlyTotalUsd, 35);
  assert.equal(tco.recommendedOption, "n8n_cloud");
  assert.equal(tco.cloudCeilingExceeded, false);
  assert.equal(tco.stayOnCurrentSuggested, true);

  // Mid-tier checks: Zapier 20k ($189), Make 40k ($38), n8n Cloud Pro 10k ($50)
  const mid = calculateTco3Way({
    monthlyRuns: 10000,
    zapierBillableSteps: 2,
    makeBillableOps: 4,
    avgLoopItems: 1,
    hasComplianceNeed: false,
    vpsMonthlyCostUsd: 8,
  });
  const midMap = new Map(mid.estimates.map((e) => [e.platform, e]));
  assert.equal(midMap.get("zapier")?.monthlyInfraOrPlanUsd, 189);
  assert.equal(midMap.get("make")?.monthlyInfraOrPlanUsd, 38);
  assert.equal(midMap.get("n8n_cloud")?.monthlyInfraOrPlanUsd, 50);

  // Ceiling check: >50,000 runs exceeds n8n Cloud self-serve Pro 50k ($120)
  const overCeiling = calculateTco3Way({
    monthlyRuns: 55000,
    zapierBillableSteps: 2,
    makeBillableOps: 2,
    avgLoopItems: 1,
    hasComplianceNeed: false,
    vpsMonthlyCostUsd: 12,
  });
  assert.equal(overCeiling.cloudCeilingExceeded, true);
  assert.equal(overCeiling.recommendedOption, "self_hosted_byoc");
});

test("calculateTco3Way recommends Self-Hosted BYOC for high volume or compliance need", () => {
  const highVol = calculateTco3Way({
    monthlyRuns: 45000,
    zapierBillableSteps: 5,
    makeBillableOps: 6,
    avgLoopItems: 3,
    hasComplianceNeed: false,
    vpsMonthlyCostUsd: 8,
  });
  assert.equal(highVol.recommendedOption, "self_hosted_byoc");
  assert.ok(highVol.annualSavingsVsZapierUsd > 0);

  const complianceLowVol = calculateTco3Way({
    monthlyRuns: 500,
    zapierBillableSteps: 4,
    makeBillableOps: 4,
    avgLoopItems: 1,
    hasComplianceNeed: true,
    vpsMonthlyCostUsd: 8,
  });
  assert.equal(complianceLowVol.recommendedOption, "self_hosted_byoc");
});

test("analyzeInput computes deterministic effort hours, migration cost, payback months, and 4-trap cutover checklist", () => {
  const ruleset = loadTestRuleset();
  const report = analyzeInput(
    loadExample("zapier-lead-to-crm-billing.json"),
    ruleset,
    {
      monthlyRuns: 2500,
      agencyHourlyRateUsd: 100,
    }
  );

  // 8 steps * 0.5h = 4.0h base
  // Step 1 Typeform trigger = +1.0h webhook/TLS
  // Step 7 Gmail action = +0.5h OAuth review gate
  // Total = 5.5h -> $550 at $100/hr
  assert.equal(report.effort.estimatedHours, 5.5);
  assert.equal(report.effort.agencyHourlyRateUsd, 100);
  assert.equal(report.effort.estimatedMigrationCostUsd, 550);
  assert.equal(report.effort.baselinePlatform, "zapier");
  // Zapier 15k tasks = $189/mo, n8n Cloud Starter = $20/mo => $169/mo savings => 550 / 169 = 3.25 mo
  assert.equal(report.effort.monthlySavingsVsBaselineUsd, 169);
  assert.equal(report.effort.paybackMonths, 3.25);

  const checklistIds = new Set(report.cutoverChecklist.map((c) => c.id));
  assert.ok(checklistIds.has("trap-oauth-reauth"));
  assert.ok(checklistIds.has("trap-webhook-tls"));
  assert.ok(checklistIds.has("trap-item-stream"));
  assert.ok(checklistIds.has("trap-idempotency-429"));

  const oauthTrap = report.cutoverChecklist.find((c) => c.id === "trap-oauth-reauth");
  const webhookTrap = report.cutoverChecklist.find((c) => c.id === "trap-webhook-tls");
  const idempTrap = report.cutoverChecklist.find((c) => c.id === "trap-idempotency-429");
  assert.equal(oauthTrap?.triggered, true);
  assert.equal(webhookTrap?.triggered, true);
  assert.equal(idempTrap?.triggered, true);
});

test("analyzeInput applies +1.5h refactor and +2.5h HTTP fallback weights on Make blueprint", () => {
  const ruleset = loadTestRuleset();
  const makeReport = analyzeInput(
    loadExample("make-ecommerce-sync.json"),
    ruleset,
    {
      monthlyRuns: 5000,
      agencyHourlyRateUsd: 120,
    }
  );

  // 6 steps * 0.5h = 3.0h
  // Step 1 Shopify trigger = +1.0h webhook/TLS
  // Step 2 Iterator (loop) = +1.5h
  // Step 3 Router = +1.5h
  // Total = 7.0h * $120/hr = $840
  assert.equal(makeReport.effort.estimatedHours, 7);
  assert.equal(makeReport.effort.estimatedMigrationCostUsd, 840);
  assert.equal(makeReport.effort.baselinePlatform, "make");

  // Unmapped app test (+2.5h HTTP fallback)
  const unmappedReport = analyzeInput("1. Custom Internal App - Sync Row", ruleset, {
    monthlyRuns: 2000,
  });
  // 1 step * 0.5h + 2.5h HTTP fallback = 3.0h (trigger is polling_only_trap so no +1.0h webhook)
  assert.equal(unmappedReport.effort.estimatedHours, 3);
  assert.equal(unmappedReport.findings[0].parity, "http_only");

  const md = formatReportMarkdown(makeReport);
  assert.match(md, /Migration Effort & Payback/);
  assert.match(md, /Cutover & Webhook Checklist/);
});
