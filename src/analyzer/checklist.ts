import {
  CutoverChecklistItem,
  ParsedWorkflow,
  StepFinding,
} from "./types.js";

function stepLabels(findings: StepFinding[]): string[] {
  return findings.map((f) => `#${f.stepIndex} ${f.stepTitle}`);
}

export function generateCutoverChecklist(
  workflows: ParsedWorkflow[],
  findings: StepFinding[]
): CutoverChecklistItem[] {
  const oauthSteps = findings.filter((f) =>
    f.flags.includes("oauth_review_gate")
  );
  const webhookSteps = findings.filter(
    (f) =>
      (f.role === "trigger" && !f.flags.includes("polling_only_trap")) ||
      f.matchedConnectorId === "webhooks"
  );
  const streamSteps = findings.filter(
    (f) => f.role === "loop" || f.role === "router"
  );
  const idempOr429Steps = findings.filter(
    (f) =>
      f.flags.includes("idempotency_required") ||
      f.flags.includes("rate_limit_429_risk")
  );
  const pollingSteps = findings.filter((f) =>
    f.flags.includes("polling_only_trap")
  );
  const paginationOrHttpSteps = findings.filter(
    (f) =>
      f.flags.includes("pagination_risk") ||
      f.flags.includes("http_fallback_required") ||
      f.parity === "http_only"
  );

  const hasMakeSource = workflows.some((w) => w.platform === "make");
  const hasLoopsOrRouters =
    workflows.some((w) => w.loopCount > 0 || w.routerCount > 0) ||
    streamSteps.length > 0;

  return [
    {
      id: "trap-oauth-reauth",
      category: "oauth",
      severity: "critical",
      title: "1. OAuth Re-Authentication & App Review Gate",
      rationale:
        "Zapier/Make hold vendor-approved OAuth apps; self-hosted or fresh n8n workspaces must re-authorize credentials and pass restricted scope reviews (Google CASA, Meta leads_retrieval, Salesforce Connected App) before live traffic.",
      affectedSteps: stepLabels(oauthSteps),
      verificationStep:
        "Create OAuth apps in client console (or Internal Workspace mode for Gmail), verify redirect URI matches WEBHOOK_URL/rest/oauth2-credential/callback, and test token refresh.",
      triggered: oauthSteps.length > 0,
    },
    {
      id: "trap-webhook-tls",
      category: "webhooks",
      severity: "critical",
      title: "2. Webhook URL & Public HTTPS/TLS Repointing",
      rationale:
        "Instant triggers and inbound webhooks fail silently or drop signatures if WEBHOOK_URL lacks valid TLS, reverse-proxy raw-body forwarding, or updated upstream endpoint URLs.",
      affectedSteps: stepLabels(webhookSteps),
      verificationStep:
        "Verify production webhook URL resolves over HTTPS (TLS 1.2+), check HMAC/signature header verification against raw payload, and shadow-route test events before cutting over.",
      triggered: webhookSteps.length > 0,
    },
    {
      id: "trap-item-stream",
      category: "data_model",
      severity: hasLoopsOrRouters || hasMakeSource ? "high" : "medium",
      title: "3. Make Iterator/Aggregator -> n8n Item-Array Stream Checks",
      rationale:
        "Make BasicFeeder/Iterator & Aggregator modules and Zapier Paths behave differently from n8n's native item-array stream; mismatched Split Out / Aggregate nodes or Switch nodes without fallbackOutput='extra' silently drop or multiply downstream writes.",
      affectedSteps: stepLabels(streamSteps),
      verificationStep:
        "Confirm Split Out produces N items per array element, downstream Aggregate re-combines only where single-summary payload is expected, and Switch v3+ sets fallbackOutput='extra'.",
      triggered: hasLoopsOrRouters || hasMakeSource,
    },
    {
      id: "trap-idempotency-429",
      category: "resilience",
      severity: "critical",
      title: "4. Idempotency & 429 Exponential Backoff on Billing/CRM Writes",
      rationale:
        "Upstream webhook retries or bursty item streams will double-charge Stripe invoices, duplicate CRM contacts, or fail on 429 rate limits (Airtable 5 req/s, Sheets 60 req/min, HubSpot burst) unless guarded.",
      affectedSteps: stepLabels(idempOr429Steps),
      verificationStep:
        "Deduplicate on upstream event.id / X-Shopify-Webhook-Id (Remove Duplicates or Postgres ops.webhook_idempotency), pass Idempotency-Key on billing mutations, and enable Retry On Fail (>=1000ms, max 3 tries).",
      triggered: idempOr429Steps.length > 0,
    },
    {
      id: "trap-polling-dedup",
      category: "resilience",
      severity: "medium",
      title: "5. Polling Trigger Cursor & Duplicate-Window Guard",
      rationale:
        "Polling triggers lack instant push guarantees and can re-fetch boundary records across poll intervals or worker restarts.",
      affectedSteps: stepLabels(pollingSteps),
      verificationStep:
        "Confirm poll interval fits SLA/API quota, verify staticData cursor persistence, or replace polling with upstream webhook automation where supported.",
      triggered: pollingSteps.length > 0,
    },
    {
      id: "trap-pagination-http",
      category: "data_model",
      severity: "medium",
      title: "6. Pagination & HTTP Fallback Payload Parity",
      rationale:
        "Search/list endpoints default to 50-100 items per page and HTTP Request fallbacks require manual auth headers, timeouts, and error status handling.",
      affectedSteps: stepLabels(paginationOrHttpSteps),
      verificationStep:
        "Enable built-in HTTP Request pagination (cursor/offset/nextURL), cap timeout <=30s, and diff sample response JSON keys against Zapier/Make field mappings.",
      triggered: paginationOrHttpSteps.length > 0,
    },
    {
      id: "cutover-shadow-rollback",
      category: "cutover",
      severity: "high",
      title: "7. Shadow-Run Verification & 7-Day Source Pause Window",
      rationale:
        "Deleting Zapier Zaps or Make scenarios on cutover day removes instant rollback safety if an edge-case payload fails in production.",
      affectedSteps: [],
      verificationStep:
        "Run 10+ historical payloads through n8n, assign Error Workflow DLQ alerting, switch live traffic, and keep source Zap/Make paused (not deleted) for 7 days.",
      triggered: true,
    },
  ];
}
