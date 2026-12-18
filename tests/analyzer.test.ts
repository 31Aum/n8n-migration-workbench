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

test("parseMakeBlueprint flattens nested router branches and counts loops", () => {
  const raw = JSON.parse(loadExample("make-ecommerce-sync.json")) as unknown;
  const workflows = parseMakeBlueprint(raw);

  assert.equal(workflows.length, 1);
  assert.equal(workflows[0].platform, "make");
  assert.equal(workflows[0].steps.length, 6);
  assert.equal(workflows[0].loopCount, 1);
  assert.equal(workflows[0].routerCount, 1);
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

test("analyzeInput flags OAuth review gate, idempotency, and 429 risks", () => {
  const ruleset = loadTestRuleset();
  const report = analyzeInput(loadExample("zapier-pasted-steps.txt"), ruleset, {
    monthlyRuns: 1500,
  });

  assert.equal(report.zeroTrustMode, true);
  assert.equal(report.summary.hasOAuthBlocker, true);
  assert.equal(report.summary.hasIdempotencyRisk, true);
  assert.ok(report.summary.flagCounts.oauth_review_gate >= 2);
  assert.ok(report.summary.flagCounts.idempotency_required >= 1);
  assert.ok(report.summary.flagCounts.rate_limit_429_risk >= 1);

  const md = formatReportMarkdown(report);
  assert.match(md, /n8n Migration Readiness & 3-Way TCO Report/);
  assert.match(md, /oauth_review_gate/);
});

test("calculateTco3Way honestly recommends n8n Cloud at low volume with no compliance need", () => {
  const lowVol = calculateTco3Way({
    monthlyRuns: 1500,
    zapierBillableSteps: 5,
    makeBillableOps: 6,
    avgLoopItems: 1,
    hasComplianceNeed: false,
    vpsMonthlyCostUsd: 8,
  });

  assert.equal(lowVol.recommendedOption, "n8n_cloud");
  assert.match(lowVol.recommendationReason, /n8n Cloud/);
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
