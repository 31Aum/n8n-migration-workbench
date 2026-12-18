import {
  ConnectorRule,
  ConnectorRuleset,
  ParsedStep,
  RiskFlag,
  StepFinding,
} from "./types.js";

export function normalizeAppIdentifier(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^(zapier|make|integromat)[:/._-]?/i, "")
    .replace(/v\d+$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function findConnectorRule(
  step: ParsedStep,
  ruleset: ConnectorRuleset
): ConnectorRule | null {
  const candidates = [
    normalizeAppIdentifier(step.appRaw),
    normalizeAppIdentifier(step.title),
  ].filter(Boolean);

  for (const candidate of candidates) {
    for (const rule of ruleset.connectors) {
      if (rule.id === candidate) {
        return rule;
      }
      if (rule.aliases.some((alias) => normalizeAppIdentifier(alias) === candidate)) {
        return rule;
      }
    }
  }

  // Fallback substring/token match on appRaw + title
  const haystack = `${step.appRaw} ${step.title} ${step.actionRaw}`.toLowerCase();
  const hayTokens = new Set(tokenize(haystack));

  for (const rule of ruleset.connectors) {
    for (const alias of rule.aliases) {
      const normalizedAlias = alias.toLowerCase().replace(/[-_]/g, " ");
      if (normalizedAlias.includes(" ") && haystack.includes(normalizedAlias)) {
        return rule;
      }
      const aliasTokens = tokenize(alias);
      if (
        aliasTokens.length > 0 &&
        aliasTokens.every((token) => hayTokens.has(token))
      ) {
        return rule;
      }
    }
  }

  return null;
}

function computeStepEffort(
  step: ParsedStep,
  matchedConnectorId: string | null,
  parity: StepFinding["parity"],
  flags: RiskFlag[]
): { effortHours: number; effortFactors: string[] } {
  let hours = 0.5;
  const factors: string[] = ["Native step baseline (+0.5h)"];

  if (flags.includes("oauth_review_gate")) {
    hours += 0.5;
    factors.push("OAuth re-auth gate (+0.5h)");
  }

  const isWebhookTls =
    (step.role === "trigger" && !flags.includes("polling_only_trap")) ||
    matchedConnectorId === "webhooks";
  if (isWebhookTls) {
    hours += 1.0;
    factors.push("Webhook / TLS endpoint (+1.0h)");
  }

  const isRefactor =
    step.role === "router" ||
    step.role === "loop" ||
    /\b(code|javascript|python|formatter)\b/i.test(
      `${step.appRaw} ${step.actionRaw} ${step.title}`
    );
  if (isRefactor) {
    hours += 1.5;
    factors.push("Branching / looping / code refactor (+1.5h)");
  }

  if (flags.includes("http_fallback_required") || parity === "http_only") {
    hours += 2.5;
    factors.push("HTTP fallback / unmapped app (+2.5h)");
  }

  return {
    effortHours: Math.round(hours * 100) / 100,
    effortFactors: factors,
  };
}

export function evaluateStepFinding(
  workflowId: string,
  workflowName: string,
  step: ParsedStep,
  ruleset: ConnectorRuleset
): StepFinding {
  const rule = findConnectorRule(step, ruleset);

  if (!rule) {
    const fallbackFlags: RiskFlag[] = ["http_fallback_required"];
    if (step.role === "trigger") {
      fallbackFlags.push("polling_only_trap");
    }
    const effort = computeStepEffort(step, null, "http_only", fallbackFlags);
    return {
      workflowId,
      workflowName,
      stepIndex: step.index,
      stepTitle: step.title,
      appRaw: step.appRaw,
      role: step.role,
      matchedConnectorId: null,
      matchedConnectorName: step.appRaw || "Unmapped Connector",
      n8nEquivalent: "n8n-nodes-base.httpRequest (verify community/built-in node)",
      parity: "http_only",
      flags: fallbackFlags,
      effortHours: effort.effortHours,
      effortFactors: effort.effortFactors,
      notes:
        "No deterministic rule matched this connector. Verify whether a built-in n8n node exists or implement via HTTP Request node.",
      mitigation:
        "Check n8n node library; if unsupported, use HTTP Request with explicit auth, pagination, and Retry On Fail.",
    };
  }

  const flagSet = new Set<RiskFlag>(rule.defaultFlags);
  if (step.role === "trigger") {
    for (const flag of rule.triggerFlags) {
      flagSet.add(flag);
    }
  } else if (step.role === "action") {
    for (const flag of rule.actionFlags) {
      flagSet.add(flag);
    }
  }

  // Action-level heuristics for pagination & idempotency
  const actionLower = `${step.actionRaw} ${step.title}`.toLowerCase();
  if (
    /(search|find|list|get all|fetch|query|lookup)/i.test(actionLower) &&
    rule.id !== "filter-paths" &&
    rule.id !== "delays"
  ) {
    flagSet.add("pagination_risk");
  }
  if (
    /(create|update|upsert|charge|refund|invoice|payment|deal|contact|order|lead)/i.test(
      actionLower
    ) &&
    ["hubspot", "salesforce", "stripe", "shopify", "airtable"].includes(rule.id)
  ) {
    flagSet.add("idempotency_required");
  }

  const n8nEquivalent =
    step.role === "trigger" && rule.n8nTriggerNode
      ? rule.n8nTriggerNode
      : rule.n8nNode;

  const flags = Array.from(flagSet);
  const effort = computeStepEffort(step, rule.id, rule.parity, flags);

  return {
    workflowId,
    workflowName,
    stepIndex: step.index,
    stepTitle: step.title,
    appRaw: step.appRaw,
    role: step.role,
    matchedConnectorId: rule.id,
    matchedConnectorName: rule.name,
    n8nEquivalent,
    parity: rule.parity,
    flags,
    effortHours: effort.effortHours,
    effortFactors: effort.effortFactors,
    notes: rule.notes,
    mitigation: rule.mitigation,
  };
}
