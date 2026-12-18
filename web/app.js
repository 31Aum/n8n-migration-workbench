(function () {
  "use strict";

  const RULESET = {
    version: "1.1.0",
    connectors: [
      {
        id: "slack",
        name: "Slack",
        aliases: ["slack", "slack:action", "slack:watch"],
        n8nNode: "n8n-nodes-base.slack",
        n8nTriggerNode: "n8n-nodes-base.slackTrigger",
        parity: "full",
        defaultFlags: ["rate_limit_429_risk"],
        triggerFlags: ["oauth_review_gate"],
        actionFlags: ["rate_limit_429_risk"],
        notes: "Slack tier-1/tier-2 Web API methods enforce ~1 req/sec per channel. Socket Mode or Events API triggers require a public HTTPS webhook URL.",
        mitigation: "Enable Retry On Fail (wait 1000ms+, max 3 tries) on Slack nodes; batch high-volume notifications."
      },
      {
        id: "gmail",
        name: "Gmail",
        aliases: ["gmail", "google-email", "googlemail"],
        n8nNode: "n8n-nodes-base.gmail",
        n8nTriggerNode: "n8n-nodes-base.gmailTrigger",
        parity: "full",
        defaultFlags: ["oauth_review_gate", "polling_only_trap"],
        triggerFlags: ["oauth_review_gate", "polling_only_trap"],
        actionFlags: ["oauth_review_gate", "rate_limit_429_risk"],
        notes: "Gmail scopes (gmail.readonly, gmail.send, gmail.modify) are Google Restricted Scopes requiring verification + CASA Tier 2/3 unless kept Internal.",
        mitigation: "Use Google Workspace 'Internal' OAuth app type for single-org deployments, or n8n Cloud managed OAuth."
      },
      {
        id: "google-sheets",
        name: "Google Sheets",
        aliases: ["google-sheets", "googlesheets", "google_sheets", "sheets"],
        n8nNode: "n8n-nodes-base.googleSheets",
        n8nTriggerNode: "n8n-nodes-base.googleSheetsTrigger",
        parity: "full",
        defaultFlags: ["rate_limit_429_risk", "polling_only_trap"],
        triggerFlags: ["polling_only_trap", "oauth_review_gate"],
        actionFlags: ["rate_limit_429_risk", "pagination_risk"],
        notes: "Google Sheets API allows 60 read/write requests per minute per user. Loops writing 1 row per item trigger 429 Quota Exceeded.",
        mitigation: "Batch rows before appending/updating, use Service Account credentials, and add a Wait node inside large loops."
      },
      {
        id: "hubspot",
        name: "HubSpot",
        aliases: ["hubspot", "hubspotcrm"],
        n8nNode: "n8n-nodes-base.hubspot",
        n8nTriggerNode: "n8n-nodes-base.hubspotTrigger",
        parity: "partial",
        defaultFlags: ["rate_limit_429_risk", "idempotency_required"],
        triggerFlags: ["polling_only_trap", "oauth_review_gate"],
        actionFlags: ["rate_limit_429_risk", "idempotency_required", "pagination_risk"],
        notes: "HubSpot enforces 100 req / 10s burst limits; native Trigger requires a Developer App for webhooks or falls back to polling.",
        mitigation: "Use HubSpot Private App token; upsert by email/external ID for idempotency; use HTTP Request for v3 batch endpoints."
      },
      {
        id: "salesforce",
        name: "Salesforce",
        aliases: ["salesforce", "sfdc"],
        n8nNode: "n8n-nodes-base.salesforce",
        n8nTriggerNode: "n8n-nodes-base.salesforceTrigger",
        parity: "partial",
        defaultFlags: ["oauth_review_gate", "idempotency_required", "pagination_risk"],
        triggerFlags: ["polling_only_trap", "oauth_review_gate"],
        actionFlags: ["idempotency_required", "pagination_risk", "rate_limit_429_risk"],
        notes: "Requires Connected App OAuth setup, enforces daily API limits, and paginates SOQL queries over 2,000 rows.",
        mitigation: "Use External ID upserts for idempotency, handle SOQL pagination (>2,000 rows), or use Outbound Messages -> Webhook."
      },
      {
        id: "stripe",
        name: "Stripe",
        aliases: ["stripe"],
        n8nNode: "n8n-nodes-base.stripe",
        n8nTriggerNode: "n8n-nodes-base.stripeTrigger",
        parity: "full",
        defaultFlags: ["idempotency_required"],
        triggerFlags: ["idempotency_required"],
        actionFlags: ["idempotency_required", "rate_limit_429_risk", "pagination_risk"],
        notes: "Stripe webhooks can deliver duplicates out of order; mutating charges/invoices without Idempotency-Key risks double billing.",
        mitigation: "Verify Stripe webhook signatures, deduplicate on event.id, and pass Idempotency-Key on HTTP mutations."
      },
      {
        id: "airtable",
        name: "Airtable",
        aliases: ["airtable"],
        n8nNode: "n8n-nodes-base.airtable",
        n8nTriggerNode: "n8n-nodes-base.airtableTrigger",
        parity: "full",
        defaultFlags: ["rate_limit_429_risk", "pagination_risk"],
        triggerFlags: ["polling_only_trap"],
        actionFlags: ["rate_limit_429_risk", "pagination_risk", "idempotency_required"],
        notes: "Airtable strictly limits API calls to 5 requests/second per base; native Trigger polls via Last Modified Time.",
        mitigation: "Use PATs, batch up to 10 records + Wait 250ms (5 req/s limit), or Airtable Automations -> Webhook."
      },
      {
        id: "notion",
        name: "Notion",
        aliases: ["notion"],
        n8nNode: "n8n-nodes-base.notion",
        n8nTriggerNode: "n8n-nodes-base.notionTrigger",
        parity: "partial",
        defaultFlags: ["rate_limit_429_risk", "polling_only_trap"],
        triggerFlags: ["polling_only_trap"],
        actionFlags: ["rate_limit_429_risk", "pagination_risk"],
        notes: "Notion averages 3 requests/second and lacks native push webhooks in most plans.",
        mitigation: "Add Retry On Fail (>=1000ms), paginate via start_cursor, and use HTTP Request for unsupported block endpoints."
      },
      {
        id: "typeform",
        name: "Typeform",
        aliases: ["typeform"],
        n8nNode: "n8n-nodes-base.httpRequest",
        n8nTriggerNode: "n8n-nodes-base.typeformTrigger",
        parity: "full",
        defaultFlags: [],
        triggerFlags: [],
        actionFlags: ["http_fallback_required", "pagination_risk"],
        notes: "Typeform Trigger uses instant webhooks cleanly; fetching historical responses requires HTTP Request.",
        mitigation: "Verify Typeform-Signature header on webhook payloads and deduplicate on form_response.token."
      },
      {
        id: "calendly",
        name: "Calendly",
        aliases: ["calendly"],
        n8nNode: "n8n-nodes-base.httpRequest",
        n8nTriggerNode: "n8n-nodes-base.calendlyTrigger",
        parity: "partial",
        defaultFlags: ["http_fallback_required"],
        triggerFlags: ["oauth_review_gate"],
        actionFlags: ["http_fallback_required", "pagination_risk"],
        notes: "Calendly Trigger supports instant webhooks on paid plans; canceling/rescheduling requires HTTP Request.",
        mitigation: "Use Calendly Trigger for events and HTTP Request with v2 Personal Access Token for follow-up lookups."
      },
      {
        id: "meta-lead-ads",
        name: "Meta Lead Ads",
        aliases: ["meta-lead-ads", "facebook-lead-ads", "facebookleadads", "meta_lead_ads", "facebook"],
        n8nNode: "n8n-nodes-base.facebookGraphApi",
        n8nTriggerNode: "n8n-nodes-base.facebookLeadAdsTrigger",
        parity: "partial",
        defaultFlags: ["oauth_review_gate", "http_fallback_required"],
        triggerFlags: ["oauth_review_gate"],
        actionFlags: ["oauth_review_gate", "http_fallback_required", "rate_limit_429_risk"],
        notes: "Requires Meta Developer App, Business Verification, and App Review for leads_retrieval in Live mode.",
        mitigation: "Budget 1-3 weeks for Meta App Review (leads_retrieval) before cutover, or bridge via webhook forwarder."
      },
      {
        id: "shopify",
        name: "Shopify",
        aliases: ["shopify"],
        n8nNode: "n8n-nodes-base.shopify",
        n8nTriggerNode: "n8n-nodes-base.shopifyTrigger",
        parity: "full",
        defaultFlags: ["rate_limit_429_risk", "idempotency_required"],
        triggerFlags: ["idempotency_required"],
        actionFlags: ["rate_limit_429_risk", "pagination_risk", "idempotency_required"],
        notes: "Shopify enforces leaky-bucket rate limits (2 req/sec REST) and sends duplicate webhook deliveries.",
        mitigation: "Deduplicate on X-Shopify-Webhook-Id, verify HMAC-SHA256, and use HTTP Request for GraphQL Admin API."
      },
      {
        id: "webhooks",
        name: "Webhooks",
        aliases: ["webhook", "webhooks", "gateway", "customwebhook", "catch-hook", "webhooks-by-zapier"],
        n8nNode: "n8n-nodes-base.respondToWebhook",
        n8nTriggerNode: "n8n-nodes-base.webhook",
        parity: "full",
        defaultFlags: ["idempotency_required"],
        triggerFlags: ["idempotency_required"],
        actionFlags: [],
        notes: "n8n Webhook node handles instant HTTP intake; Respond to Webhook requires responseMode='responseNode'.",
        mitigation: "Authenticate inbound webhooks (Header Auth or HMAC) and deduplicate on upstream event/webhook ID."
      },
      {
        id: "http",
        name: "HTTP Request",
        aliases: ["http", "http-request", "api-request", "util:http", "webhooks-custom-request"],
        n8nNode: "n8n-nodes-base.httpRequest",
        n8nTriggerNode: "n8n-nodes-base.webhook",
        parity: "full",
        defaultFlags: ["pagination_risk", "rate_limit_429_risk"],
        triggerFlags: [],
        actionFlags: ["pagination_risk", "rate_limit_429_risk"],
        notes: "Direct HTTP calls in Zapier/Make often hide pagination or retry defaults.",
        mitigation: "Configure HTTP Request built-in Pagination, timeout <=30s, and Retry On Fail for 429/5xx."
      },
      {
        id: "filter-paths",
        name: "Filter / Paths / Router",
        aliases: ["filter", "paths", "router", "basicrouter", "switch", "if", "branch"],
        n8nNode: "n8n-nodes-base.if",
        n8nTriggerNode: null,
        parity: "full",
        defaultFlags: [],
        triggerFlags: [],
        actionFlags: [],
        notes: "Switch nodes silently drop unmatched items unless fallbackOutput='extra' is configured.",
        mitigation: "Use Switch v3+ with named outputs and fallbackOutput='extra' wired to a log/NoOp branch."
      },
      {
        id: "looping",
        name: "Looping / Iterator",
        aliases: ["loop", "looping", "looping-by-zapier", "iterator", "basicfeeder", "aggregator", "split"],
        n8nNode: "n8n-nodes-base.splitOut",
        n8nTriggerNode: null,
        parity: "full",
        defaultFlags: ["rate_limit_429_risk"],
        triggerFlags: [],
        actionFlags: ["rate_limit_429_risk"],
        notes: "n8n processes arrays natively as items (1 execution regardless of item count), eliminating loop task multipliers.",
        mitigation: "Replace loops with Split Out or Loop Over Items (Split In Batches) + Wait node for rate-limited APIs."
      },
      {
        id: "delays",
        name: "Delay / Schedule / Sleep",
        aliases: ["delay", "delay-by-zapier", "sleep", "schedule", "schedule-by-zapier", "wait"],
        n8nNode: "n8n-nodes-base.wait",
        n8nTriggerNode: "n8n-nodes-base.scheduleTrigger",
        parity: "full",
        defaultFlags: [],
        triggerFlags: [],
        actionFlags: [],
        notes: "Long waits (>60s) in n8n persist execution state to Postgres/SQLite and resume later, freeing worker memory.",
        mitigation: "Use n8n Wait node for delays (>60s persists to DB); set timezone explicitly on Schedule Trigger."
      }
    ]
  };

  const FLAG_META = {
    oauth_review_gate: { label: "OAUTH REVIEW", cls: "badge-high", sev: 3 },
    idempotency_required: { label: "IDEMPOTENCY", cls: "badge-high", sev: 3 },
    polling_only_trap: { label: "POLLING TRAP", cls: "badge-med", sev: 2 },
    pagination_risk: { label: "PAGINATION", cls: "badge-med", sev: 2 },
    rate_limit_429_risk: { label: "429 RISK", cls: "badge-med", sev: 2 },
    http_fallback_required: { label: "HTTP FALLBACK", cls: "badge-med", sev: 2 }
  };

  const SAMPLES = {
    zapier: {
      filename: "zapier-lead-to-crm-billing.json",
      content: JSON.stringify({
        zaps: [{
          id: "zap-lead-crm-billing-101",
          title: "Inbound Lead Qualification -> HubSpot -> Stripe Invoice -> Slack & Gmail",
          steps: [
            { id: 1, type_of: "read", app: "typeform", action: "new_entry", title: "Typeform: New Form Entry" },
            { id: 2, type_of: "filter", app: "filter", action: "filter_continue", title: "Filter: Qualified Budget >= $5,000" },
            { id: 3, type_of: "write", app: "hubspot", action: "create_or_update_contact", title: "HubSpot: Create or Update Contact" },
            { id: 4, type_of: "write", app: "stripe", action: "create_invoice", title: "Stripe: Create Draft Invoice" },
            { id: 5, type_of: "write", app: "slack", action: "send_channel_message", title: "Slack: Notify #sales-deals" },
            { id: 6, type_of: "write", app: "google-sheets", action: "create_spreadsheet_row", title: "Google Sheets: Append Lead Row" },
            { id: 7, type_of: "write", app: "gmail", action: "send_email", title: "Gmail: Send Welcome Email" },
            { id: 8, type_of: "write", app: "delay", action: "delay_for", title: "Delay: Wait 1 Day for Follow-up" }
          ]
        }]
      }, null, 2)
    },
    make: {
      filename: "make-ecommerce-sync.json",
      content: JSON.stringify({
        name: "Shopify Order Sync -> Iterator -> Router -> Airtable / HTTP / Slack",
        flow: [
          { id: 1, module: "shopify:watchOrders", metadata: { designer: { name: "Shopify: Watch New Paid Orders" } } },
          { id: 2, module: "builtin:BasicFeeder", metadata: { designer: { name: "Iterator: Split Line Items" } } },
          {
            id: 3,
            module: "builtin:BasicRouter",
            metadata: { designer: { name: "Router: VIP vs Standard Fulfillment" } },
            routes: [
              { flow: [{ id: 4, module: "airtable:ActionCreateRecord", metadata: { designer: { name: "Airtable: Log VIP Line Item" } } }] },
              { flow: [{ id: 5, module: "http:ActionSendData", metadata: { designer: { name: "HTTP: Push to Legacy ERP" } } }] }
            ]
          },
          { id: 6, module: "slack:ActionPostMessage", metadata: { designer: { name: "Slack: Post Fulfillment Summary" } } }
        ]
      }, null, 2)
    },
    text: {
      filename: "zapier-pasted-steps.txt",
      content: [
        "1. Meta Lead Ads - New Lead",
        "2. Filter - Exclude test and disposable emails",
        "3. Salesforce - Upsert Lead",
        "4. Delay - Wait 15 minutes",
        "5. Gmail - Send Intro Email",
        "6. Google Sheets - Append Lead Row"
      ].join("\n")
    }
  };

  // Verified December 2026 annual-equivalent tiers
  const ZAPIER_TIERS = [
    [100, 0, "Free (100 tasks)"],
    [750, 19.99, "Professional (750 tasks)"],
    [2000, 49, "Professional (2k tasks)"],
    [5000, 89, "Professional (5k tasks)"],
    [10000, 129, "Professional (10k tasks)"],
    [20000, 189, "Professional (20k tasks)"],
    [50000, 289, "Professional (50k tasks)"],
    [100000, 489, "Professional (100k tasks)"]
  ];

  const MAKE_TIERS = [
    [1000, 0, "Free (1k credits)"],
    [10000, 12, "Core (10k credits)"],
    [20000, 21, "Core (20k credits)"],
    [40000, 38, "Core (40k credits)"],
    [80000, 72, "Core (80k credits)"],
    [150000, 129, "Core (150k credits)"],
    [300000, 237, "Core (300k credits)"]
  ];

  const N8N_CLOUD_TIERS = [
    [2500, 20, "Starter (2.5k execs)"],
    [10000, 50, "Pro 10k (10k execs)"],
    [50000, 120, "Pro 50k (50k execs)"]
  ];

  const KIT_PRICE_USD = 49;

  let lastReport = null;
  let activeSourceName = SAMPLES.zapier.filename;
  let expandedSteps = new Set();
  let checkedItems = new Set();

  function round2(v) {
    return Math.round(v * 100) / 100;
  }

  function formatMoney(v) {
    return "$" + Number(v).toLocaleString("en-US", {
      minimumFractionDigits: Number.isInteger(v) ? 0 : 2,
      maximumFractionDigits: 2
    });
  }

  function formatHours(h) {
    return Number(h).toFixed(1) + "h";
  }

  function getBaselineAnnualSavings(report) {
    return report.effort.baselinePlatform === "make"
      ? report.tco.annualSavingsVsMakeUsd
      : report.tco.annualSavingsVsZapierUsd;
  }

  function niceAxisMax(rawMax) {
    const safeMax = Math.max(100, rawMax);
    const rawStep = safeMax / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    const mult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
    return mult * mag * 4;
  }

  function formatAxisDollar(val) {
    if (val <= 0) return "$0";
    if (val >= 1000) {
      const k = val / 1000;
      return "$" + (Number.isInteger(k) ? k : k.toFixed(1).replace(/\.0$/, "")) + "k";
    }
    return "$" + Math.round(val);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizeAppId(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/^(zapier|make|integromat)[:/._-]?/i, "")
      .replace(/v\d+$/i, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function tokenize(value) {
    return String(value || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  }

  function findRule(step) {
    const candidates = [normalizeAppId(step.appRaw), normalizeAppId(step.title)].filter(Boolean);
    for (const c of candidates) {
      for (const r of RULESET.connectors) {
        if (r.id === c || r.aliases.some((a) => normalizeAppId(a) === c)) return r;
      }
    }
    const hay = (step.appRaw + " " + step.title + " " + step.actionRaw).toLowerCase();
    const hayTokens = new Set(tokenize(hay));
    for (const r of RULESET.connectors) {
      for (const a of r.aliases) {
        const clean = a.toLowerCase().replace(/[-_]/g, " ");
        if (clean.includes(" ") && hay.includes(clean)) return r;
        const aTokens = tokenize(a);
        if (aTokens.length > 0 && aTokens.every((t) => hayTokens.has(t))) return r;
      }
    }
    return null;
  }

  function inferRole(idx, appRaw, actionRaw, typeOf) {
    const typeLower = String(typeOf || "").trim().toLowerCase();
    const c = (appRaw + " " + actionRaw).toLowerCase();
    if (
      idx === 0 ||
      typeLower === "read" ||
      typeLower === "trigger" ||
      /\btrigger\b/.test(c) ||
      typeLower.includes("watch") ||
      typeLower.includes("customwebhook")
    ) {
      return "trigger";
    }
    if (c.includes("filter")) return "filter";
    if (c.includes("router") || c.includes("path") || c.includes("branch") || typeLower.includes("basicrouter")) return "router";
    if (c.includes("loop") || c.includes("feeder") || c.includes("iterator") || c.includes("aggregator") || typeLower.includes("basicfeeder")) return "loop";
    if (c.includes("delay") || c.includes("sleep") || c.includes("wait")) return "delay";
    return "action";
  }

  function isNonBillableZapierStep(role, appRaw, actionRaw) {
    if (role === "trigger" || role === "filter" || role === "router") return true;
    return /\bformatter\b/.test((appRaw + " " + actionRaw).toLowerCase());
  }

  function isMakeErrorHandler(fullModule) {
    const lower = String(fullModule || "").toLowerCase();
    return (
      lower.includes("error") ||
      lower.includes("builtin:ignore") ||
      lower.includes("builtin:rollback") ||
      lower.includes("builtin:resume") ||
      lower.includes("builtin:commit") ||
      lower.includes("builtin:break")
    );
  }

  function parseInput(rawText) {
    const trimmed = rawText.trim();
    if (!trimmed) throw new Error("Drop a JSON/text export or paste workflow steps.");

    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      const json = JSON.parse(trimmed);
      if (json && Array.isArray(json.flow)) {
        const steps = [];
        let loopCount = 0;
        let routerCount = 0;
        function walk(mods) {
          for (const m of mods) {
            const modStr = m.module || "unknown:unknown";
            const parts = modStr.split(":");
            const appRaw = parts[0] || "unknown";
            const actionRaw = parts.slice(1).join(":") || modStr;
            const role = inferRole(steps.length, appRaw, actionRaw, modStr);
            if (role === "loop") loopCount++;
            if (role === "router") routerCount++;
            const isBillableTask = role !== "router" && !isMakeErrorHandler(modStr);
            steps.push({
              index: steps.length + 1,
              appRaw,
              actionRaw,
              title: (m.metadata && m.metadata.designer && m.metadata.designer.name) || (appRaw + ": " + actionRaw),
              role,
              isBillableTask
            });
            if (Array.isArray(m.routes)) {
              for (const rt of m.routes) {
                if (Array.isArray(rt.flow)) walk(rt.flow);
              }
            }
          }
        }
        walk(json.flow);
        return [{ id: "make-1", name: json.name || "Make.com Blueprint", platform: "make", steps, loopCount, routerCount }];
      }

      const zaps = Array.isArray(json)
        ? json
        : Array.isArray(json.zaps)
          ? json.zaps
          : Array.isArray(json.steps) || (json.nodes && typeof json.nodes === "object")
            ? [json]
            : null;
      if (!zaps) {
        throw new Error("Unrecognized JSON structure: expected Make 'flow' or Zapier 'zaps'/'steps'.");
      }

      return zaps.map((zap, zi) => {
        const rawSteps = Array.isArray(zap.steps)
          ? zap.steps
          : zap.nodes
            ? Object.values(zap.nodes).sort((a, b) => Number(a.id || 0) - Number(b.id || 0))
            : [];
        let loopCount = 0;
        let routerCount = 0;
        const steps = rawSteps.map((s, idx) => {
          const appRaw = typeof s.app === "string"
            ? s.app
            : (s.app && (s.app.slug || s.app.key || s.app.title)) ||
              (typeof s.selected_api === "string"
                ? s.selected_api.replace(/@[\d.]+$/, "").replace(/(CLI)?API$/i, "").trim()
                : "unknown");
          const actionRaw = s.action || s.title || s.label || "step";
          const role = inferRole(idx, appRaw, actionRaw, s.type_of || s.type);
          if (role === "loop") loopCount++;
          if (role === "router") routerCount++;
          return {
            index: idx + 1,
            appRaw,
            actionRaw,
            title: s.title || s.label || (appRaw + " - " + actionRaw),
            role,
            isBillableTask: !isNonBillableZapierStep(role, appRaw, actionRaw)
          };
        });
        return {
          id: String(zap.id || "zap-" + (zi + 1)),
          name: zap.title || zap.name || "Zapier Workflow",
          platform: "zapier",
          steps,
          loopCount,
          routerCount
        };
      });
    }

    let lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    if (lines.length === 1 && /(?:->|→)/.test(lines[0])) {
      lines = lines[0].split(/\s*(?:->|→)\s*/).filter(Boolean);
    }
    let loopCount = 0;
    let routerCount = 0;
    const steps = lines.map((line, idx) => {
      const cleaned = line
        .replace(/^\d+[.)]\s*/, "")
        .replace(/^[-*•]\s*/, "")
        .replace(/^(?:trigger|action|step\s*\d+)\s*:\s*/i, "")
        .trim();
      const m = cleaned.match(/^([^:–—-]+?)\s*(?::|–|—|-)\s*(.+)$/);
      const appRaw = m ? m[1].trim() : cleaned;
      const actionRaw = m ? m[2].trim() : "step";
      const role = inferRole(idx, appRaw, actionRaw, "");
      if (role === "loop") loopCount++;
      if (role === "router") routerCount++;
      return {
        index: idx + 1,
        appRaw,
        actionRaw,
        title: cleaned,
        role,
        isBillableTask: !isNonBillableZapierStep(role, appRaw, actionRaw)
      };
    });
    return [{ id: "zapier-text-1", name: "Pasted Step List", platform: "zapier-text", steps, loopCount, routerCount }];
  }

  function computeStepEffort(step, matchedConnectorId, parity, flags) {
    let hours = 0.5;
    const factors = ["Native step baseline (+0.5h)"];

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
      /\b(code|javascript|python|formatter)\b/i.test(step.appRaw + " " + step.actionRaw + " " + step.title);
    if (isRefactor) {
      hours += 1.5;
      factors.push("Branching / looping / code refactor (+1.5h)");
    }

    if (flags.includes("http_fallback_required") || parity === "http_only") {
      hours += 2.5;
      factors.push("HTTP fallback / unmapped app (+2.5h)");
    }

    return { effortHours: round2(hours), effortFactors: factors };
  }

  function evaluateStep(wf, step) {
    const rule = findRule(step);
    if (!rule) {
      const flags = ["http_fallback_required"];
      if (step.role === "trigger") flags.push("polling_only_trap");
      const effort = computeStepEffort(step, null, "http_only", flags);
      return {
        workflowName: wf.name,
        stepIndex: step.index,
        stepTitle: step.title,
        appRaw: step.appRaw,
        role: step.role,
        matchedConnectorId: null,
        n8nEquivalent: "n8n-nodes-base.httpRequest",
        parity: "http_only",
        flags,
        effortHours: effort.effortHours,
        effortFactors: effort.effortFactors,
        notes: "No deterministic rule matched this connector. Verify community/built-in nodes or use HTTP Request.",
        mitigation: "Use HTTP Request node with explicit auth headers, pagination, and Retry On Fail."
      };
    }

    const flagSet = new Set(rule.defaultFlags);
    const roleFlags = step.role === "trigger" ? rule.triggerFlags : step.role === "action" ? rule.actionFlags : [];
    roleFlags.forEach((f) => flagSet.add(f));

    const actionLower = (step.actionRaw + " " + step.title).toLowerCase();
    if (/(search|find|list|get all|fetch|query|lookup)/i.test(actionLower) && rule.id !== "filter-paths" && rule.id !== "delays") {
      flagSet.add("pagination_risk");
    }
    if (
      /(create|update|upsert|charge|refund|invoice|payment|deal|contact|order|lead)/i.test(actionLower) &&
      ["hubspot", "salesforce", "stripe", "shopify", "airtable"].includes(rule.id)
    ) {
      flagSet.add("idempotency_required");
    }

    const flags = Array.from(flagSet);
    const n8nEquivalent = step.role === "trigger" && rule.n8nTriggerNode ? rule.n8nTriggerNode : rule.n8nNode;
    const effort = computeStepEffort(step, rule.id, rule.parity, flags);

    return {
      workflowName: wf.name,
      stepIndex: step.index,
      stepTitle: step.title,
      appRaw: step.appRaw,
      role: step.role,
      matchedConnectorId: rule.id,
      n8nEquivalent,
      parity: rule.parity,
      flags,
      effortHours: effort.effortHours,
      effortFactors: effort.effortFactors,
      notes: rule.notes,
      mitigation: rule.mitigation
    };
  }

  function priceTier(units, tiers, fallbackFn) {
    for (const [lim, usd, tierName] of tiers) {
      if (units <= lim) return { usd, tierName, ceilingExceeded: false };
    }
    return fallbackFn(units);
  }

  function calculateTco(monthlyRuns, zapSteps, makeOps, loopMult, vpsCost, hasCompliance) {
    const zapTasks = monthlyRuns * zapSteps * loopMult;
    const makeCredits = monthlyRuns * makeOps * loopMult;

    const zapPlan = priceTier(zapTasks, ZAPIER_TIERS, (u) => ({
      usd: round2(489 + Math.ceil((u - 100000) / 50000) * 200),
      tierName: `Enterprise Est. (${u.toLocaleString()} tasks)`,
      ceilingExceeded: false
    }));

    const makePlan = priceTier(makeCredits, MAKE_TIERS, (u) => ({
      usd: round2(237 + Math.ceil((u - 300000) / 100000) * 79),
      tierName: `Core Scale (${Math.ceil(u / 1000)}k credits)`,
      ceilingExceeded: false
    }));

    const n8nPlan = priceTier(monthlyRuns, N8N_CLOUD_TIERS, (u) => ({
      usd: round2(120 + Math.ceil((u - 50000) / 50000) * 150),
      tierName: "Enterprise (>50k Cloud ceiling)",
      ceilingExceeded: true
    }));

    const backupUsd = 2;
    const byocInfra = round2(vpsCost + backupUsd);
    const byocOps = 25;
    const byocTotal = round2(byocInfra + byocOps);

    const isLowVolumeUnder20k = zapTasks < 20000 && makeCredits < 20000;
    const stayOnCurrentSuggested = !hasCompliance && isLowVolumeUnder20k && Math.min(zapPlan.usd, makePlan.usd) <= n8nPlan.usd;

    let recommendedOption = "n8n_cloud";
    let reason = "";

    if (hasCompliance) {
      recommendedOption = "self_hosted_byoc";
      reason = "Compliance / data residency enabled: Self-Hosted BYOC in a client-owned VPC keeps PII and credentials off multi-tenant clouds while remaining SUL-compliant.";
    } else if (n8nPlan.ceilingExceeded) {
      recommendedOption = "self_hosted_byoc";
      reason = `At ${monthlyRuns.toLocaleString()} executions/mo, volume exceeds n8n Cloud's 50,000-execution self-serve ceiling (Pro 50k at $120/mo). Self-Hosted BYOC ($${byocTotal}/mo ops-adjusted) or n8n Enterprise is required.`;
    } else if (n8nPlan.usd <= byocTotal || (monthlyRuns <= 10000 && n8nPlan.usd - byocInfra < 30)) {
      recommendedOption = "n8n_cloud";
      const caveat = isLowVolumeUnder20k
        ? ` Note: Under 20k tasks/mo, staying on Make.com (${formatMoney(makePlan.usd)}/mo) or Zapier (${formatMoney(zapPlan.usd)}/mo) can remain cheaper than migrating if your current bill is <= ${formatMoney(n8nPlan.usd)}/mo and loops are minimal.`
        : "";
      reason = `Honest ROI Check: At ${monthlyRuns.toLocaleString()} executions/mo with zero compliance residency requirement, n8n Cloud (${n8nPlan.tierName} at ${formatMoney(n8nPlan.usd)}/mo) beats Self-Hosted BYOC (${formatMoney(byocInfra)}/mo infra + ${formatMoney(byocOps)}/mo ops buffer = ${formatMoney(byocTotal)}/mo) with managed OAuth and zero CVE patching.${caveat}`;
    } else {
      recommendedOption = "self_hosted_byoc";
      reason = `At ${monthlyRuns.toLocaleString()} executions/mo, n8n Cloud costs ${formatMoney(n8nPlan.usd)}/mo vs. Self-Hosted BYOC at ${formatMoney(byocInfra)}/mo infra (${formatMoney(byocTotal)}/mo ops-adjusted), saving ${formatMoney(round2((n8nPlan.usd - byocTotal) * 12))}/yr over n8n Cloud.`;
    }

    const chosenMonthly = recommendedOption === "n8n_cloud" ? n8nPlan.usd : byocTotal;

    return {
      recommendedOption,
      cloudCeilingExceeded: n8nPlan.ceilingExceeded,
      stayOnCurrentSuggested,
      reason,
      chosenMonthly,
      annualSavingsVsZapierUsd: round2((zapPlan.usd - chosenMonthly) * 12),
      annualSavingsVsMakeUsd: round2((makePlan.usd - chosenMonthly) * 12),
      estimates: [
        {
          key: "zapier",
          label: "Zapier Professional",
          tier: zapPlan.tierName,
          units: zapTasks.toLocaleString() + " tasks/mo",
          infra: zapPlan.usd,
          ops: 0,
          total: zapPlan.usd,
          annual: round2(zapPlan.usd * 12)
        },
        {
          key: "make",
          label: "Make.com Core",
          tier: makePlan.tierName,
          units: makeCredits.toLocaleString() + " credits/mo",
          infra: makePlan.usd,
          ops: 0,
          total: makePlan.usd,
          annual: round2(makePlan.usd * 12)
        },
        {
          key: "n8n_cloud",
          label: "n8n Cloud",
          tier: n8nPlan.tierName,
          units: monthlyRuns.toLocaleString() + " execs/mo",
          infra: n8nPlan.usd,
          ops: 0,
          total: n8nPlan.usd,
          annual: round2(n8nPlan.usd * 12)
        },
        {
          key: "self_hosted_byoc",
          label: "Self-Hosted BYOC",
          tier: `VPS $${vpsCost} + Backups $${backupUsd} + Ops $${byocOps}`,
          units: monthlyRuns.toLocaleString() + " execs/mo",
          infra: byocInfra,
          ops: byocOps,
          total: byocTotal,
          annual: round2(byocTotal * 12)
        }
      ]
    };
  }

  function generateCutoverChecklist(workflows, findings) {
    const labels = (arr) => arr.map((f) => `#${f.stepIndex} ${f.stepTitle}`);
    const oauthSteps = findings.filter((f) => f.flags.includes("oauth_review_gate"));
    const webhookSteps = findings.filter(
      (f) => (f.role === "trigger" && !f.flags.includes("polling_only_trap")) || f.matchedConnectorId === "webhooks"
    );
    const streamSteps = findings.filter((f) => f.role === "loop" || f.role === "router");
    const idempOr429Steps = findings.filter(
      (f) => f.flags.includes("idempotency_required") || f.flags.includes("rate_limit_429_risk")
    );
    const pollingSteps = findings.filter((f) => f.flags.includes("polling_only_trap"));
    const paginationOrHttp = findings.filter(
      (f) => f.flags.includes("pagination_risk") || f.flags.includes("http_fallback_required") || f.parity === "http_only"
    );
    const hasMake = workflows.some((w) => w.platform === "make");
    const hasLoopsOrRouters = workflows.some((w) => w.loopCount > 0 || w.routerCount > 0) || streamSteps.length > 0;

    return [
      {
        id: "trap-oauth-reauth",
        severity: "critical",
        title: "1. OAuth Re-Authentication & App Review Gate",
        rationale: "Self-hosted or fresh n8n workspaces cannot inherit Zapier/Make vendor OAuth tokens and must pass restricted scope reviews (Google CASA, Meta leads_retrieval, Salesforce Connected App).",
        affectedSteps: labels(oauthSteps),
        verificationStep: "Confirm redirect URI matches WEBHOOK_URL/rest/oauth2-credential/callback, use Internal mode for single-org Gmail, and test token refresh.",
        triggered: oauthSteps.length > 0
      },
      {
        id: "trap-webhook-tls",
        severity: "critical",
        title: "2. Webhook URL & Public HTTPS/TLS Repointing",
        rationale: "Instant triggers and inbound webhooks fail or break HMAC signatures if WEBHOOK_URL lacks TLS 1.2+, raw-body proxy forwarding, or updated upstream endpoint URLs.",
        affectedSteps: labels(webhookSteps),
        verificationStep: "Confirm public HTTPS TLS resolution, verify HMAC/signature headers on raw body, and dual-test payloads before switching upstream webhook URLs.",
        triggered: webhookSteps.length > 0
      },
      {
        id: "trap-item-stream",
        severity: hasLoopsOrRouters || hasMake ? "high" : "medium",
        title: "3. Make Iterator/Aggregator -> n8n Item-Array Stream Checks",
        rationale: "Make BasicFeeder/Iterator & Aggregator modules and Zapier Paths differ from n8n's native item-array stream; Switch nodes silently drop unmatched items without fallbackOutput='extra'.",
        affectedSteps: labels(streamSteps),
        verificationStep: "Confirm Split Out emits N items cleanly, Aggregate re-combines only where summary payloads are required, and Switch v3+ sets fallbackOutput='extra'.",
        triggered: hasLoopsOrRouters || hasMake
      },
      {
        id: "trap-idempotency-429",
        severity: "critical",
        title: "4. Idempotency & 429 Exponential Backoff on Billing/CRM Writes",
        rationale: "Webhook retries or bursty item streams will double-charge Stripe invoices, duplicate CRM contacts, or fail on 429 rate limits (Airtable 5 req/s, Sheets 60 req/min) unless guarded.",
        affectedSteps: labels(idempOr429Steps),
        verificationStep: "Deduplicate on upstream event.id (Remove Duplicates or Postgres ops.webhook_idempotency), pass Idempotency-Key on mutations, and enable Retry On Fail (>=1000ms, max 3 tries).",
        triggered: idempOr429Steps.length > 0
      },
      {
        id: "trap-polling-dedup",
        severity: "medium",
        title: "5. Polling Trigger Cursor & Duplicate-Window Guard",
        rationale: "Polling triggers introduce latency and can re-ingest boundary records across restarts.",
        affectedSteps: labels(pollingSteps),
        verificationStep: "Confirm poll interval fits quota, verify staticData cursor persistence, or replace polling with upstream webhook automation.",
        triggered: pollingSteps.length > 0
      },
      {
        id: "trap-pagination-http",
        severity: "medium",
        title: "6. Pagination & HTTP Fallback Payload Parity",
        rationale: "Search/list actions default to 50-100 items per page and HTTP Request fallbacks require explicit auth, timeouts, and error status mapping.",
        affectedSteps: labels(paginationOrHttp),
        verificationStep: "Enable HTTP Request built-in Pagination (cursor/offset/nextURL), cap timeout <=30s, and diff JSON response keys.",
        triggered: paginationOrHttp.length > 0
      },
      {
        id: "cutover-shadow-rollback",
        severity: "high",
        title: "7. Shadow-Run Verification & 7-Day Source Pause Window",
        rationale: "Deleting Zapier Zaps or Make scenarios on cutover day removes instant rollback safety.",
        affectedSteps: [],
        verificationStep: "Replay 10+ historical payloads in n8n, attach Error Workflow DLQ alerting, and keep source Zap/Make paused (not deleted) for 7 days.",
        triggered: true
      }
    ];
  }

  function analyzeAndRender() {
    const t0 = performance.now();
    const errEl = document.getElementById("errorBanner");
    const receiptEl = document.getElementById("parseReceipt");
    const workspaceEl = document.getElementById("workspaceMain");
    errEl.textContent = "";
    errEl.classList.add("hidden");

    try {
      const rawText = document.getElementById("workflowInput").value;
      const workflows = parseInput(rawText);
      if (!workflows.length || workflows.every((w) => w.steps.length === 0)) {
        throw new Error("No workflow steps found in input.");
      }
      const monthlyRuns = Math.max(100, Number(document.getElementById("runsSlider").value) || 2500);
      const vpsCost = Math.max(0, Number(document.getElementById("vpsCostInput").value) || 0);
      const agencyRate = Math.max(1, Number(document.getElementById("agencyRateInput").value) || 100);
      const hasCompliance = document.getElementById("complianceToggle").checked;

      const findings = [];
      let penalty = 0;
      let oauthCount = 0;
      let idempCount = 0;
      let totalHours = 0;

      for (const wf of workflows) {
        for (const step of wf.steps) {
          const finding = evaluateStep(wf, step);
          findings.push(finding);
          totalHours += finding.effortHours;
          if (!finding.matchedConnectorId && finding.appRaw) penalty += 8;
          for (const fl of finding.flags) {
            if (fl === "oauth_review_gate") oauthCount++;
            if (fl === "idempotency_required") idempCount++;
            penalty += fl === "oauth_review_gate" || fl === "idempotency_required" ? 6 : 3;
          }
        }
      }

      totalHours = round2(totalHours);
      const score = Math.max(15, Math.min(100, Math.round(100 - penalty / Math.max(1, findings.length / 4))));
      const grade = score < 55 ? "D" : score < 72 ? "C" : score < 88 ? "B" : "A";

      const zapSteps = Math.max(1, workflows.reduce((s, w) => s + w.steps.filter((x) => x.isBillableTask).length, 0));
      const makeOps = Math.max(1, workflows.reduce((s, w) => s + w.steps.filter((x) => x.role !== "router" && x.role !== "filter" && x.isBillableTask).length, 0));
      const loopMult = workflows.some((w) => w.loopCount > 0) ? 5 : 1;

      const tco = calculateTco(monthlyRuns, zapSteps, makeOps, loopMult, vpsCost, hasCompliance);
      const baselinePlatform = workflows.some((w) => w.platform === "make") ? "make" : "zapier";
      const monthlySavingsVsZapier = round2(tco.annualSavingsVsZapierUsd / 12);
      const monthlySavingsVsMake = round2(tco.annualSavingsVsMakeUsd / 12);
      const monthlySavings = baselinePlatform === "make" ? monthlySavingsVsMake : monthlySavingsVsZapier;
      const migrationCost = round2(totalHours * agencyRate);
      const paybackMonths = monthlySavings > 0 ? round2(migrationCost / monthlySavings) : null;

      const effort = {
        agencyHourlyRateUsd: agencyRate,
        estimatedHours: totalHours,
        estimatedMigrationCostUsd: migrationCost,
        baselinePlatform,
        monthlySavingsVsBaselineUsd: monthlySavings,
        monthlySavingsVsZapierUsd: monthlySavingsVsZapier,
        monthlySavingsVsMakeUsd: monthlySavingsVsMake,
        paybackMonths
      };

      const checklist = generateCutoverChecklist(workflows, findings);
      const elapsedMs = Math.max(0.1, performance.now() - t0).toFixed(1);

      lastReport = {
        generatedAt: new Date().toISOString(),
        rulesetVersion: RULESET.version,
        zeroTrustMode: true,
        sourceName: activeSourceName,
        elapsedMs,
        score,
        grade,
        oauthCount,
        idempCount,
        workflows,
        findings,
        tco,
        effort,
        checklist
      };

      receiptEl.classList.remove("is-error");
      workspaceEl.classList.remove("is-stale");
      renderAll(lastReport);
    } catch (err) {
      const isEmpty = !document.getElementById("workflowInput").value.trim();
      errEl.textContent = err instanceof Error ? err.message : String(err);
      errEl.classList.remove("hidden");
      receiptEl.textContent = isEmpty
        ? "Input empty — awaiting workflow source"
        : "Parse error — dossier below is stale";
      receiptEl.classList.add("is-error");
      if (lastReport) {
        workspaceEl.classList.add("is-stale");
      }
    }
  }

  function renderAll(report) {
    // Parse receipt
    document.getElementById("parseReceipt").textContent =
      `Parsed ${report.sourceName} in ${report.elapsedMs} ms · ${report.findings.length} steps · 0 network requests`;

    renderDossierHeader(report);
    renderKpiStrip(report);
    renderFlowMapperSvg(report);
    renderContextualCallout(report);
    renderFindingsTable(report);
    renderTcoTab(report);
    renderBreakevenSvg(report);
    renderChecklist(report);
    renderKitPayback(report);
  }

  function renderDossierHeader(report) {
    const by = document.getElementById("preparedByInput").value.trim();
    const forClient = document.getElementById("preparedForInput").value.trim();
    const header = document.getElementById("dossierHeader");

    if (by || forClient) {
      header.classList.remove("hidden");
    } else {
      header.classList.add("hidden");
    }

    const wfName = report.workflows[0] ? report.workflows[0].name : "Workflow Migration Assessment";
    document.getElementById("dossierTitle").textContent = wfName;
    document.getElementById("dossierPreparedBy").textContent = by ? `Prepared by: ${by}` : "";
    document.getElementById("dossierPreparedFor").textContent = forClient ? `Prepared for: ${forClient}` : "";
    document.getElementById("dossierDate").textContent = `Generated ${new Date().toLocaleDateString()} · Zero-Trust Local Audit`;
  }

  function renderKpiStrip(report) {
    const fullCount = report.findings.filter((f) => f.parity === "full").length;
    const partialCount = report.findings.filter((f) => f.parity === "partial").length;
    const httpCount = report.findings.filter((f) => f.parity === "http_only").length;
    const total = Math.max(1, report.findings.length);

    const baselineAnnual = getBaselineAnnualSavings(report);
    const baselineLabel = report.effort.baselinePlatform === "make" ? "Make.com" : "Zapier";
    const recName = report.tco.recommendedOption === "n8n_cloud" ? "n8n Cloud" : "Self-Hosted BYOC";
    const recEst = report.tco.estimates.find((e) => e.key === report.tco.recommendedOption);

    const totalFlags = report.findings.reduce((s, f) => s + f.flags.length, 0);
    const paybackStr = report.effort.paybackMonths !== null
      ? `${report.effort.paybackMonths.toFixed(1)} mo payback`
      : "No monthly savings";

    document.getElementById("kpiStrip").innerHTML = `
      <div class="kpi-cell">
        <div class="kpi-label">Readiness Score</div>
        <div class="kpi-value">${report.score} / 100 <span class="badge ${report.score >= 72 ? "badge-ok" : "badge-med"}">Grade ${report.grade}</span></div>
        <div class="parity-bar" title="${fullCount} full · ${partialCount} partial · ${httpCount} HTTP fallback">
          <span class="parity-seg-full" style="width:${(fullCount / total) * 100}%"></span>
          <span class="parity-seg-partial" style="width:${(partialCount / total) * 100}%"></span>
          <span class="parity-seg-http" style="width:${(httpCount / total) * 100}%"></span>
        </div>
        <div class="kpi-sub">${fullCount} full &middot; ${partialCount} partial &middot; ${httpCount} HTTP</div>
      </div>
      <div class="kpi-cell">
        <div class="kpi-label">Silent Traps &amp; OAuth</div>
        <div class="kpi-value">${report.oauthCount} OAuth &middot; ${report.idempCount} Idemp.</div>
        <div class="kpi-sub">${totalFlags} total risk flags across ${report.findings.length} steps</div>
      </div>
      <div class="kpi-cell">
        <div class="kpi-label">Year-1 Savings vs. ${baselineLabel}</div>
        <div class="kpi-value">${baselineAnnual >= 0 ? formatMoney(baselineAnnual) : "-" + formatMoney(Math.abs(baselineAnnual))}/yr</div>
        <div class="kpi-sub">Rec: ${recName} (${formatMoney(recEst ? recEst.total : 0)}/mo)</div>
      </div>
      <div class="kpi-cell">
        <div class="kpi-label">Effort / Payback</div>
        <div class="kpi-value">${formatHours(report.effort.estimatedHours)} &middot; ${formatMoney(report.effort.estimatedMigrationCostUsd)}</div>
        <div class="kpi-sub">${paybackStr} @ ${formatMoney(report.effort.agencyHourlyRateUsd)}/hr</div>
      </div>
    `;
  }

  function stepStatusKind(f) {
    if (f.parity === "http_only" || f.parity === "http_fallback") return "danger";
    if (f.parity === "partial") return "warn";
    return "ok";
  }

  function renderFlowMapperSvg(report) {
    const wfName = report.workflows.map((w) => w.name).join(" · ");
    document.getElementById("workflowTitleMeta").textContent = `${wfName} (${report.findings.length} steps)`;

    const nodes = report.findings;
    const nodeW = 166;
    const nodeH = 74;
    const gap = 26;
    const padX = 12;
    const padY = 12;
    const totalW = Math.max(480, padX * 2 + nodes.length * nodeW + Math.max(0, nodes.length - 1) * gap);
    const totalH = padY * 2 + nodeH;

    const palette = {
      ok: { stroke: "var(--ok-ink)", fill: "var(--ok-bg)" },
      warn: { stroke: "var(--warn-ink)", fill: "var(--warn-bg)" },
      danger: { stroke: "var(--danger-ink)", fill: "var(--danger-bg)" }
    };

    const parts = [];
    nodes.forEach((f, idx) => {
      const x = padX + idx * (nodeW + gap);
      const y = padY;
      const kind = stepStatusKind(f);
      const p = palette[kind];
      const shortTitle = f.stepTitle.length > 20 ? f.stepTitle.slice(0, 19) + "…" : f.stepTitle;
      const rawNode = f.n8nEquivalent.replace("n8n-nodes-base.", "");
      const shortNode = rawNode.length > 18 ? rawNode.slice(0, 17) + "…" : rawNode;

      if (idx < nodes.length - 1) {
        const x1 = x + nodeW;
        const x2 = x1 + gap - 4;
        const cy = y + nodeH / 2;
        parts.push(`<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="var(--border-strong)" stroke-width="1.5"/>`);
        parts.push(`<polygon points="${x2},${cy - 4} ${x2 + 5},${cy} ${x2},${cy + 4}" fill="var(--text-muted)"/>`);
      }

      parts.push(`
        <g class="flow-node-group" data-finding-idx="${idx}" tabindex="0" role="button" aria-label="Step ${f.stepIndex}: ${escapeHtml(f.stepTitle)}">
          <title>${escapeHtml(f.stepTitle)} → ${escapeHtml(f.n8nEquivalent)}</title>
          <rect x="${x}" y="${y}" width="${nodeW}" height="${nodeH}" rx="6" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1"/>
          <rect x="${x}" y="${y}" width="4" height="${nodeH}" rx="2" fill="${p.stroke}"/>
          <rect x="${x + 12}" y="${y + 8}" width="26" height="15" rx="3" fill="${p.fill}" stroke="${p.stroke}" stroke-width="0.75"/>
          <text x="${x + 25}" y="${y + 18.5}" text-anchor="middle" font-family="var(--font-mono)" font-size="9.5" font-weight="600" fill="${p.stroke}">#${f.stepIndex}</text>
          <text x="${x + nodeW - 10}" y="${y + 18.5}" text-anchor="end" font-family="var(--font-mono)" font-size="9.5" fill="var(--text-muted)">${formatHours(f.effortHours)}</text>
          <text x="${x + 12}" y="${y + 39}" font-family="var(--font-sans)" font-size="11.5" font-weight="600" fill="var(--text-primary)">${escapeHtml(shortTitle)}</text>
          <text x="${x + 12}" y="${y + 58}" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-secondary)">&rarr; ${escapeHtml(shortNode)}</text>
        </g>
      `);
    });

    const wrap = document.getElementById("flowMapperWrap");
    wrap.innerHTML = `<svg class="flow-svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}" xmlns="http://www.w3.org/2000/svg">${parts.join("")}</svg>`;

    wrap.querySelectorAll(".flow-node-group").forEach((g) => {
      const activate = () => {
        const idx = Number(g.getAttribute("data-finding-idx"));
        expandedSteps.add(idx);
        renderFindingsTable(lastReport);
        const row = document.querySelector(`tr.finding-row[data-finding-idx="${idx}"]`);
        if (row) row.scrollIntoView({ behavior: "smooth", block: "nearest" });
      };
      g.addEventListener("click", activate);
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(); }
      });
    });
  }

  function renderContextualCallout(report) {
    const el = document.getElementById("contextualCallout");
    const runs = Number(document.getElementById("runsSlider").value) || 2500;
    const triggers = [];
    if (report.oauthCount > 0) triggers.push(`${report.oauthCount} OAuth review gate(s)`);
    if (report.idempCount > 0) triggers.push(`${report.idempCount} idempotency-critical write(s)`);
    if (runs >= 10000 || report.tco.cloudCeilingExceeded) triggers.push("high-volume queue/VPS readiness");

    if (triggers.length === 0) {
      el.classList.add("hidden");
      return;
    }

    const baselineAnnual = getBaselineAnnualSavings(report);
    const paybackDays = baselineAnnual > 0 ? Math.max(1, Math.ceil((KIT_PRICE_USD / baselineAnnual) * 365)) : null;
    const paybackNote = paybackDays
      ? ` At ${formatMoney(baselineAnnual)}/yr in savings, the $${KIT_PRICE_USD} Agency Hardening Kit pays for itself in ${paybackDays} day${paybackDays === 1 ? "" : "s"}.`
      : "";

    el.innerHTML = `<strong>Cutover risk detected:</strong> This workflow carries ${escapeHtml(triggers.join(", "))}. Ensure Postgres webhook idempotency (<code>ops.webhook_idempotency</code>) and DLQ error replay before switching production webhooks.${escapeHtml(paybackNote)}`;
    el.classList.remove("hidden");
  }

  function renderFindingsTable(report) {
    const tbody = document.querySelector("#findingsTable tbody");
    tbody.innerHTML = report.findings.map((f, idx) => {
      const maxSev = f.flags.reduce((m, fl) => Math.max(m, (FLAG_META[fl] && FLAG_META[fl].sev) || 1), 0);
      const sevClass = maxSev >= 3 ? "sev-high" : maxSev >= 2 || f.parity !== "full" ? "sev-med" : "sev-ok";
      const isExpanded = expandedSteps.has(idx);

      const badges = f.flags.length
        ? f.flags.map((fl) => {
            const meta = FLAG_META[fl] || { label: fl, cls: "badge-med" };
            return `<span class="badge ${meta.cls}">${meta.label}</span>`;
          }).join("")
        : `<span class="badge badge-ok">CLEAN</span>`;

      const factorPills = f.effortFactors.map((ef) => `<span class="effort-pill">${escapeHtml(ef)}</span>`).join("");

      return `
        <tr class="finding-row ${sevClass}" data-finding-idx="${idx}" aria-expanded="${isExpanded}">
          <td class="num">${f.stepIndex}</td>
          <td><strong>${escapeHtml(f.stepTitle)}</strong></td>
          <td><code>${escapeHtml(f.n8nEquivalent)}</code></td>
          <td>${escapeHtml(f.parity)}</td>
          <td class="num effort-cell">${formatHours(f.effortHours)}</td>
          <td>${badges}</td>
          <td class="row-toggle-cell">
            <svg class="row-chevron" width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M6 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </td>
        </tr>
        <tr class="finding-detail-row ${isExpanded ? "" : "hidden"}" data-detail-for="${idx}">
          <td colspan="7" class="finding-detail-cell">
            <div class="detail-grid">
              <div>
                <p><strong>Mitigation:</strong> ${escapeHtml(f.mitigation)}</p>
                <p><strong>Operational note:</strong> ${escapeHtml(f.notes)}</p>
              </div>
              <div>
                <p><strong>Effort breakdown (${formatHours(f.effortHours)}):</strong></p>
                <div class="effort-pills">${factorPills}</div>
              </div>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".finding-row").forEach((row) => {
      row.addEventListener("click", () => {
        const idx = Number(row.getAttribute("data-finding-idx"));
        if (expandedSteps.has(idx)) expandedSteps.delete(idx);
        else expandedSteps.add(idx);
        renderFindingsTable(lastReport);
      });
    });
  }

  function renderTcoTab(report) {
    const recLabel = report.tco.recommendedOption === "n8n_cloud" ? "n8n Cloud" : "Self-Hosted BYOC";
    document.getElementById("tcoRecommendation").innerHTML =
      `<strong>Recommendation: ${recLabel}</strong> &mdash; ${escapeHtml(report.tco.reason)}`;

    const maxMonthly = Math.max(1, ...report.tco.estimates.map((e) => e.total));
    const barsEl = document.getElementById("tcoBars");
    barsEl.innerHTML = report.tco.estimates.map((e) => {
      const isRec = e.key === report.tco.recommendedOption;
      const pct = Math.max(2, (e.total / maxMonthly) * 100);
      let fillHtml = "";
      if (e.key === "self_hosted_byoc") {
        const infraPct = (e.infra / maxMonthly) * 100;
        const opsPct = (e.ops / maxMonthly) * 100;
        fillHtml = `
          <div class="tco-bar-fill tco-fill-byoc-infra" style="width:${infraPct.toFixed(1)}%" title="Infra: ${formatMoney(e.infra)}/mo"></div>
          <div class="tco-bar-fill tco-fill-byoc-ops" style="width:${opsPct.toFixed(1)}%" title="Ops buffer: ${formatMoney(e.ops)}/mo"></div>
        `;
      } else {
        const cls = e.key === "zapier" ? "tco-fill-zapier" : e.key === "make" ? "tco-fill-make" : "tco-fill-n8n";
        fillHtml = `<div class="tco-bar-fill ${cls}" style="width:${pct.toFixed(1)}%"></div>`;
      }

      return `
        <div class="tco-bar-row">
          <div class="tco-bar-head">
            <span class="tco-bar-label">
              ${escapeHtml(e.label)}
              ${isRec ? `<span class="badge badge-ok">RECOMMENDED</span>` : ""}
            </span>
            <span class="tco-bar-value">${formatMoney(e.total)}/mo</span>
          </div>
          <div class="tco-bar-track">${fillHtml}</div>
          <div class="tco-bar-meta">${escapeHtml(e.tier)} &middot; ${escapeHtml(e.units)}</div>
        </div>
      `;
    }).join("");

    const tbody = document.querySelector("#tcoTable tbody");
    tbody.innerHTML = report.tco.estimates.map((e) => {
      const recCls = e.key === report.tco.recommendedOption ? "row-recommended" : "";
      return `
        <tr class="${recCls}">
          <td><strong>${escapeHtml(e.label)}</strong></td>
          <td>${escapeHtml(e.tier)}</td>
          <td class="num">${escapeHtml(e.units)}</td>
          <td class="num">${formatMoney(e.infra)}</td>
          <td class="num">${formatMoney(e.ops)}</td>
          <td class="num"><strong>${formatMoney(e.total)}</strong></td>
          <td class="num">${formatMoney(e.annual)}</td>
        </tr>
      `;
    }).join("");
  }

  function renderBreakevenSvg(report) {
    const baselineKey = report.effort.baselinePlatform;
    const baselineEst = report.tco.estimates.find((e) => e.key === baselineKey);
    const recEst = report.tco.estimates.find((e) => e.key === report.tco.recommendedOption);

    const currentMonthly = baselineEst ? baselineEst.total : 0;
    const n8nMonthly = recEst ? recEst.total : 0;
    const upFrontCost = report.effort.estimatedMigrationCostUsd;

    const w = 440;
    const h = 196;
    const ml = 50;
    const mr = 18;
    const mt = 20;
    const mb = 30;
    const plotW = w - ml - mr;
    const plotH = h - mt - mb;

    const rawMaxY = Math.max(100, currentMonthly * 12, upFrontCost + n8nMonthly * 12) * 1.1;
    const maxY = niceAxisMax(rawMaxY);
    const xOf = (m) => ml + (m / 12) * plotW;
    const yOf = (val) => mt + plotH - (val / maxY) * plotH;

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((f) => {
      const val = maxY * f;
      const y = yOf(val);
      return `
        <line x1="${ml}" y1="${y}" x2="${w - mr}" y2="${y}" stroke="var(--border-subtle)" stroke-width="1"/>
        <text x="${ml - 6}" y="${y + 3.5}" text-anchor="end" font-family="var(--font-mono)" font-size="9.5" fill="var(--text-muted)">${formatAxisDollar(val)}</text>
      `;
    }).join("");

    const monthTicks = [0, 3, 6, 9, 12].map((m) => {
      const x = xOf(m);
      return `<text x="${x}" y="${h - 10}" text-anchor="middle" font-family="var(--font-mono)" font-size="9.5" fill="var(--text-muted)">M${m}</text>`;
    }).join("");

    const currX1 = xOf(0), currY1 = yOf(0), currX2 = xOf(12), currY2 = yOf(currentMonthly * 12);
    const n8nX1 = xOf(0), n8nY1 = yOf(upFrontCost), n8nX2 = xOf(12), n8nY2 = yOf(upFrontCost + n8nMonthly * 12);

    let breakevenMarker = "";
    const payback = report.effort.paybackMonths;
    if (payback !== null && payback > 0 && payback <= 12) {
      const bx = xOf(payback);
      const by = yOf(currentMonthly * payback);
      const labelAnchor = payback > 8.5 ? "end" : "start";
      const labelDx = payback > 8.5 ? -6 : payback < 2.5 ? 10 : 6;
      breakevenMarker = `
        <line x1="${bx}" y1="${mt}" x2="${bx}" y2="${mt + plotH}" stroke="var(--ok-ink)" stroke-width="1.25" stroke-dasharray="3 3"/>
        <circle cx="${bx}" cy="${by}" r="3.5" fill="var(--ok-ink)"/>
        <text x="${bx + labelDx}" y="${mt + 12}" text-anchor="${labelAnchor}" font-family="var(--font-mono)" font-size="10" font-weight="600" fill="var(--ok-ink)">Breakeven ${payback.toFixed(1)}m</text>
      `;
    }

    const baseLabel = baselineKey === "make" ? "Make.com" : "Zapier";
    document.getElementById("breakevenLegend").innerHTML = `
      <span class="breakeven-legend-item">
        <span class="legend-swatch legend-swatch-base"></span>
        <span>${escapeHtml(baseLabel)} (${formatMoney(currentMonthly * 12)}/yr)</span>
      </span>
      <span class="breakeven-legend-item">
        <span class="legend-swatch legend-swatch-n8n"></span>
        <span>Migration + n8n (${formatMoney(upFrontCost + n8nMonthly * 12)}/yr)</span>
      </span>
    `;
    document.getElementById("breakevenChartWrap").innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" aria-label="12-month cumulative cost comparison chart">
        ${gridLines}
        ${monthTicks}
        <line x1="${ml}" y1="${mt + plotH}" x2="${w - mr}" y2="${mt + plotH}" stroke="var(--border-strong)" stroke-width="1"/>
        <line x1="${currX1}" y1="${currY1}" x2="${currX2}" y2="${currY2}" stroke="var(--text-muted)" stroke-width="2" stroke-dasharray="5 3"/>
        <line x1="${n8nX1}" y1="${n8nY1}" x2="${n8nX2}" y2="${n8nY2}" stroke="var(--accent-ink)" stroke-width="2.25"/>
        ${breakevenMarker}
      </svg>
    `;
  }

  function renderChecklist(report) {
    const items = report.cutoverChecklist || report.checklist;
    const triggeredCount = items.filter((i) => i.triggered).length;
    document.getElementById("checklistCount").textContent = String(triggeredCount);

    const doneCount = items.filter((i) => checkedItems.has(i.id)).length;
    document.getElementById("checklistProgress").textContent = `${doneCount}/${items.length} verified · ${triggeredCount} triggered`;

    const container = document.getElementById("checklistContainer");
    container.innerHTML = items.map((item) => {
      const isChecked = checkedItems.has(item.id);
      const sevBadge = item.triggered
        ? `<span class="badge ${item.severity === "critical" ? "badge-high" : "badge-med"}">TRIGGERED</span>`
        : `<span class="badge badge-ok">STANDARD</span>`;
      const affectedHtml = item.affectedSteps.length
        ? `<div class="affected-tags">${item.affectedSteps.map((s) => `<span class="effort-pill">${escapeHtml(s)}</span>`).join("")}</div>`
        : "";

      return `
        <div class="checklist-item ${item.triggered ? "is-triggered" : ""} ${isChecked ? "is-checked" : ""}">
          <div class="checklist-top">
            <label class="checklist-check">
              <input type="checkbox" data-check-id="${escapeHtml(item.id)}" ${isChecked ? "checked" : ""} />
              <span class="checklist-title">${escapeHtml(item.title)}</span>
            </label>
            ${sevBadge}
          </div>
          <div class="checklist-body">
            <p>${escapeHtml(item.rationale)}</p>
            <div class="checklist-verify">Verify: ${escapeHtml(item.verificationStep)}</div>
            ${affectedHtml}
          </div>
        </div>
      `;
    }).join("");

    container.querySelectorAll("input[type='checkbox']").forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.getAttribute("data-check-id");
        if (cb.checked) checkedItems.add(id);
        else checkedItems.delete(id);
        renderChecklist(lastReport);
      });
    });
  }

  function renderKitPayback(report) {
    const baselineAnnual = getBaselineAnnualSavings(report);
    const line = document.getElementById("kitPaybackLine");
    if (baselineAnnual > 0) {
      const days = Math.max(1, Math.ceil((KIT_PRICE_USD / baselineAnnual) * 365));
      line.textContent = `At ${formatMoney(baselineAnnual)}/yr in savings, the $${KIT_PRICE_USD} Agency Hardening Kit pays for itself in ${days} day${days === 1 ? "" : "s"}.`;
    } else {
      line.textContent = "Includes SUL-safe single-tenant Docker/Caddy stacks, Postgres idempotency tables, and DLQ replay workflows.";
    }
  }

  function toMarkdown(report) {
    const by = document.getElementById("preparedByInput").value.trim();
    const forClient = document.getElementById("preparedForInput").value.trim();
    const lines = [
      "# n8n Migration Readiness & 3-Way TCO Report",
      `- Generated: ${report.generatedAt} (100% Local / Zero-Network)`,
      ...(by ? [`- Prepared By: ${by}`] : []),
      ...(forClient ? [`- Prepared For: ${forClient}`] : []),
      `- Readiness Score: ${report.score}/100 (Grade ${report.grade})`,
      `- Migration Effort: ${formatHours(report.effort.estimatedHours)} (${formatMoney(report.effort.estimatedMigrationCostUsd)} @ ${formatMoney(report.effort.agencyHourlyRateUsd)}/hr) — ${report.effort.paybackMonths !== null ? report.effort.paybackMonths + " mo payback" : "no monthly payback"}`,
      `- Recommendation: **${report.tco.recommendedOption === "n8n_cloud" ? "n8n Cloud" : "Self-Hosted BYOC"}** — ${report.tco.reason}`,
      "",
      "## 3-Way TCO (Dec 2026 Pricing)",
      "| Platform | Tier | Units | Monthly | 12-Month |",
      "|---|---|---|---:|---:|",
      ...report.tco.estimates.map((e) => `| ${e.label} | ${e.tier} | ${e.units} | $${e.total.toFixed(2)} | $${e.annual.toFixed(2)} |`),
      "",
      "## Step Parity & Effort",
      "| # | Step | n8n Node | Parity | Effort | Flags |",
      "|---:|---|---|---|---:|---|",
      ...report.findings.map((f) => `| ${f.stepIndex} | ${f.stepTitle} | \`${f.n8nEquivalent}\` | ${f.parity} | ${formatHours(f.effortHours)} | ${f.flags.join(", ") || "none"} |`),
      "",
      "## Cutover & Webhook Checklist",
      ...report.checklist.map((c) => `- [${checkedItems.has(c.id) ? "x" : " "}] **[${c.triggered ? "TRIGGERED" : "STANDARD"}] ${c.title}** — ${c.verificationStep}`)
    ];
    return lines.join("\n");
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function setActivePreset(sampleKey) {
    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-sample") === sampleKey);
    });
  }

  function loadSample(sampleKey) {
    const sample = SAMPLES[sampleKey];
    if (!sample) return;
    activeSourceName = sample.filename;
    document.getElementById("workflowInput").value = sample.content;
    setActivePreset(sampleKey);
    if (sampleKey === "text") {
      document.getElementById("sourceEditorWrap").classList.remove("hidden");
      document.getElementById("toggleSourceEditorBtn").setAttribute("aria-expanded", "true");
      document.getElementById("toggleSourceEditorBtn").textContent = "Hide editor";
    }
    expandedSteps.clear();
    analyzeAndRender();
  }

  // Wire live input listeners (<16ms recalculation)
  const runsSlider = document.getElementById("runsSlider");
  const runsNumber = document.getElementById("runsNumber");

  runsSlider.addEventListener("input", () => {
    runsNumber.value = runsSlider.value;
    analyzeAndRender();
  });
  runsNumber.addEventListener("input", () => {
    const val = Math.max(100, Math.min(100000, Number(runsNumber.value) || 100));
    runsSlider.value = String(val);
    analyzeAndRender();
  });
  document.getElementById("vpsCostInput").addEventListener("input", analyzeAndRender);
  document.getElementById("agencyRateInput").addEventListener("input", analyzeAndRender);
  document.getElementById("complianceToggle").addEventListener("change", analyzeAndRender);
  document.getElementById("workflowInput").addEventListener("input", () => {
    activeSourceName = "pasted-input";
    setActivePreset("");
    analyzeAndRender();
  });
  document.getElementById("preparedByInput").addEventListener("input", () => lastReport && renderDossierHeader(lastReport));
  document.getElementById("preparedForInput").addEventListener("input", () => lastReport && renderDossierHeader(lastReport));

  // Toggle raw source editor
  const toggleEditorBtn = document.getElementById("toggleSourceEditorBtn");
  const editorWrap = document.getElementById("sourceEditorWrap");
  toggleEditorBtn.addEventListener("click", () => {
    const isHidden = editorWrap.classList.toggle("hidden");
    toggleEditorBtn.setAttribute("aria-expanded", String(!isHidden));
    toggleEditorBtn.textContent = isHidden ? "Paste / edit text" : "Hide editor";
  });

  // Sample preset buttons
  document.getElementById("loadSampleZapier").addEventListener("click", () => loadSample("zapier"));
  document.getElementById("loadSampleMake").addEventListener("click", () => loadSample("make"));
  document.getElementById("loadSampleText").addEventListener("click", () => loadSample("text"));

  // File drag & drop + file browse
  const dropZone = document.getElementById("dropZone");
  const fileInput = document.getElementById("fileInput");
  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      activeSourceName = file.name;
      setActivePreset("");
      document.getElementById("workflowInput").value = String(reader.result || "");
      expandedSteps.clear();
      analyzeAndRender();
    };
    reader.readAsText(file);
  }
  fileInput.addEventListener("change", (e) => handleFile(e.target.files[0]));
  dropZone.addEventListener("click", (e) => {
    if (e.target.closest("label")) return;
    fileInput.click();
  });
  dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });
  dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.classList.add("drag-over"); });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    if (e.dataTransfer && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
  });

  // Underline view tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-tab");
      document.querySelectorAll(".tab-btn").forEach((b) => {
        const active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", String(active));
      });
      document.querySelectorAll(".tab-panel").forEach((panel) => {
        panel.classList.toggle("is-active", panel.id === `panel-${target}`);
      });
    });
  });

  // Topbar actions
  document.getElementById("printPdfBtn").addEventListener("click", () => window.print());
  const copyBriefBtn = document.getElementById("copyBriefBtn");
  copyBriefBtn.addEventListener("click", () => {
    if (!lastReport || !navigator.clipboard) return;
    navigator.clipboard.writeText(toMarkdown(lastReport)).then(() => {
      copyBriefBtn.textContent = "Copied";
      setTimeout(() => { copyBriefBtn.textContent = "Copy Brief"; }, 1400);
    });
  });
  document.getElementById("downloadMdBtn").addEventListener("click", () => {
    if (lastReport) downloadFile("n8n-migration-report.md", toMarkdown(lastReport), "text/markdown");
  });
  document.getElementById("downloadJsonBtn").addEventListener("click", () => {
    if (lastReport) downloadFile("n8n-migration-report.json", JSON.stringify(lastReport, null, 2), "application/json");
  });

  // Light / Dark neutral carbon toggle (respects system preference unless overridden in localStorage)
  const THEME_KEY = "n8n-workbench-theme";
  const themeBtn = document.getElementById("themeToggle");
  const darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function getSavedTheme() {
    try {
      const val = localStorage.getItem(THEME_KEY);
      return val === "dark" || val === "light" ? val : null;
    } catch (e) {
      return null;
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    themeBtn.textContent = theme === "dark" ? "Light" : "Dark";
    themeBtn.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
  }

  applyTheme(getSavedTheme() || (darkQuery && darkQuery.matches ? "dark" : "light"));

  themeBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (e) {}
  });

  if (darkQuery && darkQuery.addEventListener) {
    darkQuery.addEventListener("change", (e) => {
      if (!getSavedTheme()) {
        applyTheme(e.matches ? "dark" : "light");
      }
    });
  }

  // Boot with default sample loaded so the workbench renders immediately
  loadSample("zapier");
})();
