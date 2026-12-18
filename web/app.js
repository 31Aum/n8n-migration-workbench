(function () {
  "use strict";

  const RULESET = {
    version: "1.0.0",
    connectors: [
      { id: "slack", name: "Slack", aliases: ["slack", "slack:action", "slack:watch"], n8nNode: "n8n-nodes-base.slack", n8nTriggerNode: "n8n-nodes-base.slackTrigger", parity: "full", defaultFlags: ["rate_limit_429_risk"], triggerFlags: ["oauth_review_gate"], actionFlags: ["rate_limit_429_risk"], mitigation: "Enable Retry On Fail (wait 1000ms+, max 3 tries) on Slack nodes; batch high-volume notifications." },
      { id: "gmail", name: "Gmail", aliases: ["gmail", "google-email", "googlemail"], n8nNode: "n8n-nodes-base.gmail", n8nTriggerNode: "n8n-nodes-base.gmailTrigger", parity: "full", defaultFlags: ["oauth_review_gate", "polling_only_trap"], triggerFlags: ["oauth_review_gate", "polling_only_trap"], actionFlags: ["oauth_review_gate", "rate_limit_429_risk"], mitigation: "Use Google Workspace 'Internal' OAuth app type for single-org deployments, or n8n Cloud managed OAuth." },
      { id: "google-sheets", name: "Google Sheets", aliases: ["google-sheets", "googlesheets", "google_sheets", "sheets"], n8nNode: "n8n-nodes-base.googleSheets", n8nTriggerNode: "n8n-nodes-base.googleSheetsTrigger", parity: "full", defaultFlags: ["rate_limit_429_risk", "polling_only_trap"], triggerFlags: ["polling_only_trap", "oauth_review_gate"], actionFlags: ["rate_limit_429_risk", "pagination_risk"], mitigation: "Batch rows before appending/updating, use Service Account credentials, and add a Wait node inside large loops." },
      { id: "hubspot", name: "HubSpot", aliases: ["hubspot", "hubspotcrm"], n8nNode: "n8n-nodes-base.hubspot", n8nTriggerNode: "n8n-nodes-base.hubspotTrigger", parity: "partial", defaultFlags: ["rate_limit_429_risk", "idempotency_required"], triggerFlags: ["polling_only_trap", "oauth_review_gate"], actionFlags: ["rate_limit_429_risk", "idempotency_required", "pagination_risk"], mitigation: "Use HubSpot Private App token; upsert by email/external ID for idempotency; use HTTP Request for v3 batch endpoints." },
      { id: "salesforce", name: "Salesforce", aliases: ["salesforce", "sfdc"], n8nNode: "n8n-nodes-base.salesforce", n8nTriggerNode: "n8n-nodes-base.salesforceTrigger", parity: "partial", defaultFlags: ["oauth_review_gate", "idempotency_required", "pagination_risk"], triggerFlags: ["polling_only_trap", "oauth_review_gate"], actionFlags: ["idempotency_required", "pagination_risk", "rate_limit_429_risk"], mitigation: "Use External ID upserts for idempotency, handle SOQL pagination (>2,000 rows), or use Outbound Messages -> Webhook." },
      { id: "stripe", name: "Stripe", aliases: ["stripe"], n8nNode: "n8n-nodes-base.stripe", n8nTriggerNode: "n8n-nodes-base.stripeTrigger", parity: "full", defaultFlags: ["idempotency_required"], triggerFlags: ["idempotency_required"], actionFlags: ["idempotency_required", "rate_limit_429_risk", "pagination_risk"], mitigation: "Verify Stripe webhook signatures, deduplicate on event.id, and pass Idempotency-Key on HTTP mutations." },
      { id: "airtable", name: "Airtable", aliases: ["airtable"], n8nNode: "n8n-nodes-base.airtable", n8nTriggerNode: "n8n-nodes-base.airtableTrigger", parity: "full", defaultFlags: ["rate_limit_429_risk", "pagination_risk"], triggerFlags: ["polling_only_trap"], actionFlags: ["rate_limit_429_risk", "pagination_risk", "idempotency_required"], mitigation: "Use PATs, batch up to 10 records + Wait 250ms (5 req/s limit), or Airtable Automations -> Webhook." },
      { id: "notion", name: "Notion", aliases: ["notion"], n8nNode: "n8n-nodes-base.notion", n8nTriggerNode: "n8n-nodes-base.notionTrigger", parity: "partial", defaultFlags: ["rate_limit_429_risk", "polling_only_trap"], triggerFlags: ["polling_only_trap"], actionFlags: ["rate_limit_429_risk", "pagination_risk"], mitigation: "Add Retry On Fail (>=1000ms), paginate via start_cursor, and use HTTP Request for unsupported block endpoints." },
      { id: "typeform", name: "Typeform", aliases: ["typeform"], n8nNode: "n8n-nodes-base.httpRequest", n8nTriggerNode: "n8n-nodes-base.typeformTrigger", parity: "full", defaultFlags: [], triggerFlags: [], actionFlags: ["http_fallback_required", "pagination_risk"], mitigation: "Verify Typeform-Signature header on webhook payloads and deduplicate on form_response.token." },
      { id: "calendly", name: "Calendly", aliases: ["calendly"], n8nNode: "n8n-nodes-base.httpRequest", n8nTriggerNode: "n8n-nodes-base.calendlyTrigger", parity: "partial", defaultFlags: ["http_fallback_required"], triggerFlags: ["oauth_review_gate"], actionFlags: ["http_fallback_required", "pagination_risk"], mitigation: "Use Calendly Trigger for events and HTTP Request with v2 Personal Access Token for follow-up lookups." },
      { id: "meta-lead-ads", name: "Meta Lead Ads", aliases: ["meta-lead-ads", "facebook-lead-ads", "facebookleadads", "meta_lead_ads", "facebook"], n8nNode: "n8n-nodes-base.facebookGraphApi", n8nTriggerNode: "n8n-nodes-base.facebookLeadAdsTrigger", parity: "partial", defaultFlags: ["oauth_review_gate", "http_fallback_required"], triggerFlags: ["oauth_review_gate"], actionFlags: ["oauth_review_gate", "http_fallback_required", "rate_limit_429_risk"], mitigation: "Budget 1-3 weeks for Meta App Review (leads_retrieval) before cutover, or bridge via webhook forwarder." },
      { id: "shopify", name: "Shopify", aliases: ["shopify"], n8nNode: "n8n-nodes-base.shopify", n8nTriggerNode: "n8n-nodes-base.shopifyTrigger", parity: "full", defaultFlags: ["rate_limit_429_risk", "idempotency_required"], triggerFlags: ["idempotency_required"], actionFlags: ["rate_limit_429_risk", "pagination_risk", "idempotency_required"], mitigation: "Deduplicate on X-Shopify-Webhook-Id, verify HMAC-SHA256, and use HTTP Request for GraphQL Admin API." },
      { id: "webhooks", name: "Webhooks", aliases: ["webhook", "webhooks", "gateway", "customwebhook", "catch-hook", "webhooks-by-zapier"], n8nNode: "n8n-nodes-base.respondToWebhook", n8nTriggerNode: "n8n-nodes-base.webhook", parity: "full", defaultFlags: ["idempotency_required"], triggerFlags: ["idempotency_required"], actionFlags: [], mitigation: "Authenticate inbound webhooks (Header Auth or HMAC) and deduplicate on upstream event/webhook ID." },
      { id: "http", name: "HTTP Request", aliases: ["http", "http-request", "api-request", "util:http", "webhooks-custom-request"], n8nNode: "n8n-nodes-base.httpRequest", n8nTriggerNode: "n8n-nodes-base.webhook", parity: "full", defaultFlags: ["pagination_risk", "rate_limit_429_risk"], triggerFlags: [], actionFlags: ["pagination_risk", "rate_limit_429_risk"], mitigation: "Configure HTTP Request built-in Pagination, timeout <=30s, and Retry On Fail for 429/5xx." },
      { id: "filter-paths", name: "Filter / Paths / Router", aliases: ["filter", "paths", "router", "basicrouter", "switch", "if", "branch"], n8nNode: "n8n-nodes-base.if", n8nTriggerNode: null, parity: "full", defaultFlags: [], triggerFlags: [], actionFlags: [], mitigation: "Use Switch v3+ with named outputs and fallbackOutput='extra' wired to a log/NoOp branch." },
      { id: "looping", name: "Looping / Iterator", aliases: ["loop", "looping", "looping-by-zapier", "iterator", "basicfeeder", "aggregator", "split"], n8nNode: "n8n-nodes-base.splitOut", n8nTriggerNode: null, parity: "full", defaultFlags: ["rate_limit_429_risk"], triggerFlags: [], actionFlags: ["rate_limit_429_risk"], mitigation: "Replace loops with Split Out or Loop Over Items (Split In Batches) + Wait node for rate-limited APIs." },
      { id: "delays", name: "Delay / Schedule / Sleep", aliases: ["delay", "delay-by-zapier", "sleep", "schedule", "schedule-by-zapier", "wait"], n8nNode: "n8n-nodes-base.wait", n8nTriggerNode: "n8n-nodes-base.scheduleTrigger", parity: "full", defaultFlags: [], triggerFlags: [], actionFlags: [], mitigation: "Use n8n Wait node for delays (>60s persists to DB); set timezone explicitly on Schedule Trigger." }
    ]
  };

  const FLAG_META = {
    oauth_review_gate: { label: "OAUTH REVIEW GATE", cls: "badge-high" },
    idempotency_required: { label: "IDEMPOTENCY", cls: "badge-high" },
    polling_only_trap: { label: "POLLING TRAP", cls: "badge-med" },
    pagination_risk: { label: "PAGINATION", cls: "badge-med" },
    rate_limit_429_risk: { label: "429 RISK", cls: "badge-med" },
    http_fallback_required: { label: "HTTP FALLBACK", cls: "badge-med" }
  };

  const SAMPLES = {
    zapier: JSON.stringify({
      zaps: [{
        id: "zap-lead-billing-101",
        title: "Inbound Lead -> CRM -> Stripe Invoice -> Slack & Sheets",
        steps: [
          { id: 1, type_of: "read", app: "typeform", action: "new_entry", title: "Typeform: New Form Entry" },
          { id: 2, type_of: "filter", app: "filter", action: "filter_continue", title: "Filter: Qualified Budget >= 5k" },
          { id: 3, type_of: "write", app: "hubspot", action: "create_or_update_contact", title: "HubSpot: Create or Update Contact" },
          { id: 4, type_of: "write", app: "stripe", action: "create_invoice", title: "Stripe: Create Draft Invoice" },
          { id: 5, type_of: "write", app: "slack", action: "send_channel_message", title: "Slack: Notify #sales-deals" },
          { id: 6, type_of: "write", app: "google-sheets", action: "create_spreadsheet_row", title: "Google Sheets: Append Lead Log" },
          { id: 7, type_of: "write", app: "gmail", action: "send_email", title: "Gmail: Send Welcome Email" }
        ]
      }]
    }, null, 2),
    make: JSON.stringify({
      name: "Shopify Order Sync -> Router -> Airtable & Slack",
      flow: [
        { id: 1, module: "shopify:watchOrders", metadata: { designer: { name: "Shopify: Watch New Orders" } } },
        { id: 2, module: "builtin:BasicFeeder", metadata: { designer: { name: "Iterator: Line Items" } } },
        {
          id: 3,
          module: "builtin:BasicRouter",
          metadata: { designer: { name: "Router: High Value vs Standard" } },
          routes: [
            { flow: [{ id: 4, module: "airtable:ActionCreateRecord", metadata: { designer: { name: "Airtable: Log VIP Order" } } }] },
            { flow: [{ id: 5, module: "http:ActionSendData", metadata: { designer: { name: "HTTP: Notify ERP Webhook" } } }] }
          ]
        },
        { id: 6, module: "slack:ActionPostMessage", metadata: { designer: { name: "Slack: Post Fulfillment Alert" } } }
      ]
    }, null, 2),
    text: [
      "1. Meta Lead Ads - New Lead",
      "2. Filter - Exclude test emails",
      "3. Salesforce - Upsert Lead",
      "4. Delay - Wait 15 minutes",
      "5. Gmail - Send Follow-up",
      "6. Google Sheets - Add Row"
    ].join("\n")
  };

  let lastReport = null;

  function normalizeAppId(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/^(zapier|make|integromat)[:/._-]?/i, "")
      .replace(/v\d+$/i, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function findRule(step) {
    const candidates = [normalizeAppId(step.appRaw), normalizeAppId(step.title)].filter(Boolean);
    for (const c of candidates) {
      for (const r of RULESET.connectors) {
        if (r.id === c || r.aliases.some((a) => normalizeAppId(a) === c)) return r;
      }
    }
    const hay = (step.appRaw + " " + step.title + " " + step.actionRaw).toLowerCase();
    for (const r of RULESET.connectors) {
      for (const a of r.aliases) {
        const clean = a.toLowerCase().replace(/[-_]/g, " ");
        if (hay.includes(clean)) return r;
      }
    }
    return null;
  }

  function inferRole(idx, appRaw, actionRaw, typeOf) {
    const typeLower = String(typeOf || "").trim().toLowerCase();
    const c = (appRaw + " " + actionRaw + " " + typeLower).toLowerCase();
    if (idx === 0 || typeLower === "read" || typeLower === "trigger" || /\btrigger\b/.test(c) || c.includes("watch") || c.includes("customwebhook")) return "trigger";
    if (c.includes("filter")) return "filter";
    if (c.includes("router") || c.includes("path") || c.includes("branch")) return "router";
    if (c.includes("loop") || c.includes("feeder") || c.includes("iterator") || c.includes("aggregator")) return "loop";
    if (c.includes("delay") || c.includes("sleep") || c.includes("wait")) return "delay";
    return "action";
  }

  function parseInput(rawText) {
    const trimmed = rawText.trim();
    if (!trimmed) throw new Error("Please drop a JSON file or paste workflow steps.");

    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      const json = JSON.parse(trimmed);
      if (json && Array.isArray(json.flow)) {
        const steps = [];
        let loopCount = 0;
        function walk(mods) {
          for (const m of mods) {
            const modStr = m.module || "unknown:unknown";
            const parts = modStr.split(":");
            const appRaw = parts[0] || "unknown";
            const actionRaw = parts.slice(1).join(":") || modStr;
            const role = inferRole(steps.length, appRaw, actionRaw, modStr);
            if (role === "loop") loopCount++;
            steps.push({
              index: steps.length + 1,
              appRaw,
              actionRaw,
              title: (m.metadata && m.metadata.designer && m.metadata.designer.name) || (appRaw + ": " + actionRaw),
              role,
              isBillableTask: true
            });
            if (Array.isArray(m.routes)) {
              for (const rt of m.routes) {
                if (Array.isArray(rt.flow)) walk(rt.flow);
              }
            }
          }
        }
        walk(json.flow);
        return [{ id: "make-1", name: json.name || "Make.com Blueprint", platform: "make", steps, loopCount }];
      }

      const zaps = Array.isArray(json) ? json : Array.isArray(json.zaps) ? json.zaps : [json];
      return zaps.map((zap, zi) => {
        const rawSteps = Array.isArray(zap.steps) ? zap.steps : zap.nodes ? Object.values(zap.nodes) : [];
        let loopCount = 0;
        const steps = rawSteps.map((s, idx) => {
          const appRaw = typeof s.app === "string" ? s.app : (s.app && (s.app.slug || s.app.title)) || s.selected_api || "unknown";
          const actionRaw = s.action || s.title || "step";
          const role = inferRole(idx, appRaw, actionRaw, s.type_of || s.type);
          if (role === "loop") loopCount++;
          return {
            index: idx + 1,
            appRaw,
            actionRaw,
            title: s.title || (appRaw + " - " + actionRaw),
            role,
            isBillableTask: role !== "trigger" && role !== "filter"
          };
        });
        return { id: String(zap.id || "zap-" + (zi + 1)), name: zap.title || zap.name || "Zapier Workflow", platform: "zapier", steps, loopCount };
      });
    }

    let lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    if (lines.length === 1 && /(?:->|→)/.test(lines[0])) {
      lines = lines[0].split(/\s*(?:->|→)\s*/).filter(Boolean);
    }
    let loopCount = 0;
    const steps = lines.map((line, idx) => {
      const cleaned = line.replace(/^\d+[.)]\s*/, "").replace(/^[-*•]\s*/, "").trim();
      const m = cleaned.match(/^([^:–—-]+?)\s*(?::|–|—|-)\s*(.+)$/);
      const appRaw = m ? m[1].trim() : cleaned;
      const actionRaw = m ? m[2].trim() : "step";
      const role = inferRole(idx, appRaw, actionRaw, "");
      if (role === "loop") loopCount++;
      return { index: idx + 1, appRaw, actionRaw, title: cleaned, role, isBillableTask: role !== "trigger" && role !== "filter" };
    });
    return [{ id: "zapier-text-1", name: "Pasted Step List", platform: "zapier-text", steps, loopCount }];
  }

  function calculateTco(monthlyRuns, zapSteps, makeOps, loopMult, vpsCost, hasCompliance) {
    const zapTasks = monthlyRuns * zapSteps * loopMult;
    const mkOps = monthlyRuns * makeOps * loopMult;

    const zapTiers = [[100,0,"Free"],[750,29.99,"Pro 750"],[2000,73.5,"Pro 2k"],[5000,103.5,"Team 5k"],[10000,154.5,"Team 10k"],[25000,298.5,"Team 25k"],[50000,598.5,"Team 50k"],[100000,1038.5,"Company 100k"]];
    let zapPlan = { usd: 1038.5 + Math.ceil(Math.max(0, zapTasks - 100000) / 50000) * 440, tier: "Enterprise Est." };
    for (const [lim, usd, tier] of zapTiers) { if (zapTasks <= lim) { zapPlan = { usd, tier }; break; } }

    const mkTiers = [[1000,0,"Free"],[10000,10.59,"Core 10k"],[20000,21.18,"Core 20k"],[40000,42.36,"Core 40k"],[80000,84.72,"Pro 80k"],[150000,158.85,"Teams 150k"]];
    let mkPlan = { usd: Math.ceil(mkOps / 10000) * 10.59, tier: "Teams Scale" };
    for (const [lim, usd, tier] of mkTiers) { if (mkOps <= lim) { mkPlan = { usd, tier }; break; } }

    const n8nTiers = [[2500,26,"Starter (€24)"],[10000,65,"Pro 10k (€60)"],[50000,130,"Pro 50k (€120)"],[150000,260,"Pro 150k (€240)"]];
    let n8nPlan = { usd: 860, tier: "Business (€800+)" };
    for (const [lim, usd, tier] of n8nTiers) { if (monthlyRuns <= lim) { n8nPlan = { usd, tier }; break; } }

    const byocInfra = vpsCost + 2;
    const byocOps = 25;
    const byocTotal = byocInfra + byocOps;

    let rec = "n8n_cloud";
    let reason = "";
    if (hasCompliance) {
      rec = "self_hosted_byoc";
      reason = "Compliance / data residency flag enabled: Self-Hosted BYOC in a client-owned VPC keeps PII & credentials off multi-tenant clouds.";
    } else if (n8nPlan.usd <= byocTotal || (monthlyRuns <= 10000 && (n8nPlan.usd - byocInfra) < 30)) {
      rec = "n8n_cloud";
      reason = "Honest ROI Check: At " + monthlyRuns.toLocaleString() + " executions/mo with no compliance residency need, n8n Cloud (" + n8nPlan.tier + " at $" + n8nPlan.usd + "/mo) beats Self-Hosted BYOC ($" + byocInfra + "/mo infra + $" + byocOps + "/mo ops maintenance = $" + byocTotal + "/mo) and includes managed OAuth.";
    } else {
      rec = "self_hosted_byoc";
      reason = "At " + monthlyRuns.toLocaleString() + " executions/mo, n8n Cloud ($" + n8nPlan.usd + "/mo) exceeds Self-Hosted BYOC ($" + byocInfra + "/mo infra, $" + byocTotal + "/mo ops-adjusted), saving $" + ((n8nPlan.usd - byocTotal) * 12).toFixed(0) + "/yr.";
    }

    return {
      recommendedOption: rec,
      reason,
      estimates: [
        { key: "zapier", label: "Zapier", tier: zapPlan.tier, units: zapTasks.toLocaleString() + " tasks/mo", infra: zapPlan.usd, ops: 0, total: zapPlan.usd },
        { key: "make", label: "Make.com", tier: mkPlan.tier, units: mkOps.toLocaleString() + " ops/mo", infra: mkPlan.usd, ops: 0, total: mkPlan.usd },
        { key: "n8n_cloud", label: "n8n Cloud", tier: n8nPlan.tier, units: monthlyRuns.toLocaleString() + " execs/mo", infra: n8nPlan.usd, ops: 0, total: n8nPlan.usd },
        { key: "self_hosted_byoc", label: "Self-Hosted BYOC", tier: "VPS $" + vpsCost + " + Backups $2", units: monthlyRuns.toLocaleString() + " execs/mo", infra: byocInfra, ops: byocOps, total: byocTotal }
      ]
    };
  }

  function analyzeAndRender() {
    const errEl = document.getElementById("errorBanner");
    errEl.textContent = "";
    try {
      const raw = document.getElementById("workflowInput").value;
      const workflows = parseInput(raw);
      const monthlyRuns = Number(document.getElementById("runsSlider").value) || 2500;
      const vpsCost = Math.max(0, Number(document.getElementById("vpsCostInput").value) || 8);
      const hasCompliance = document.getElementById("complianceToggle").checked;

      const findings = [];
      let penalty = 0;
      let oauthCount = 0;
      let idempCount = 0;

      for (const wf of workflows) {
        for (const step of wf.steps) {
          const rule = findRule(step);
          const flags = new Set(rule ? rule.defaultFlags : ["http_fallback_required"]);
          if (rule) {
            (step.role === "trigger" ? rule.triggerFlags : rule.actionFlags).forEach((f) => flags.add(f));
          } else if (step.role === "trigger") {
            flags.add("polling_only_trap");
          }
          const flagArr = Array.from(flags);
          if (flagArr.includes("oauth_review_gate")) oauthCount++;
          if (flagArr.includes("idempotency_required")) idempCount++;
          penalty += (rule ? 0 : 8) + flagArr.length * 4;

          findings.push({
            stepIndex: step.index,
            workflowName: wf.name,
            stepTitle: step.title,
            n8nEquivalent: rule ? (step.role === "trigger" && rule.n8nTriggerNode ? rule.n8nTriggerNode : rule.n8nNode) : "n8n-nodes-base.httpRequest",
            parity: rule ? rule.parity : "http_only",
            flags: flagArr,
            mitigation: rule ? rule.mitigation : "Verify n8n community/built-in node or implement via HTTP Request."
          });
        }
      }

      const score = Math.max(15, Math.min(100, Math.round(100 - penalty / Math.max(1, findings.length / 4))));
      const zapSteps = Math.max(1, workflows.reduce((s, w) => s + w.steps.filter((x) => x.isBillableTask).length, 0));
      const makeOps = Math.max(1, workflows.reduce((s, w) => s + w.steps.length, 0));
      const loopMult = workflows.some((w) => w.loopCount > 0) ? 5 : 1;
      const tco = calculateTco(monthlyRuns, zapSteps, makeOps, loopMult, vpsCost, hasCompliance);

      lastReport = { generatedAt: new Date().toISOString(), zeroTrustMode: true, score, workflows, findings, tco };
      renderReport(lastReport, oauthCount, idempCount);
    } catch (err) {
      errEl.textContent = err instanceof Error ? err.message : String(err);
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderReport(report, oauthCount, idempCount) {
    document.getElementById("resultsSection").classList.remove("hidden");

    const kpiGrid = document.getElementById("kpiGrid");
    kpiGrid.innerHTML = [
      { label: "Readiness Score", value: report.score + "/100" },
      { label: "Total Steps Analyzed", value: String(report.findings.length) },
      { label: "OAuth / Idempotency Risks", value: oauthCount + " OAuth / " + idempCount + " Idemp." },
      { label: "Recommended Hosting", value: report.tco.recommendedOption === "n8n_cloud" ? "n8n Cloud" : "Self-Hosted BYOC" }
    ].map((k) => `<div class="kpi-card"><div class="kpi-label">${k.label}</div><div class="kpi-value">${escapeHtml(k.value)}</div></div>`).join("");

    document.getElementById("tcoRecommendation").innerHTML =
      `<strong>Recommendation: ${report.tco.recommendedOption === "n8n_cloud" ? "n8n Cloud" : "Self-Hosted BYOC"}</strong> &mdash; ${escapeHtml(report.tco.reason)}`;

    const tcoBody = document.querySelector("#tcoTable tbody");
    tcoBody.innerHTML = report.tco.estimates.map((e) => {
      const recCls = e.key === report.tco.recommendedOption ? "row-recommended" : "";
      return `<tr class="${recCls}">
        <td><strong>${escapeHtml(e.label)}</strong></td>
        <td>${escapeHtml(e.tier)}</td>
        <td>${escapeHtml(e.units)}</td>
        <td>$${e.infra.toFixed(2)}</td>
        <td>$${e.ops.toFixed(2)}</td>
        <td><strong>$${e.total.toFixed(2)}</strong></td>
        <td>$${(e.total * 12).toFixed(2)}</td>
      </tr>`;
    }).join("");

    const fBody = document.querySelector("#findingsTable tbody");
    fBody.innerHTML = report.findings.map((f) => {
      const badges = f.flags.length
        ? f.flags.map((fl) => {
            const m = FLAG_META[fl] || { label: fl, cls: "badge-med" };
            return `<span class="badge ${m.cls}">${m.label}</span>`;
          }).join("")
        : `<span class="badge badge-ok">CLEAN</span>`;
      return `<tr>
        <td>${f.stepIndex}</td>
        <td>${escapeHtml(f.stepTitle)}</td>
        <td><code>${escapeHtml(f.n8nEquivalent)}</code></td>
        <td>${escapeHtml(f.parity)}</td>
        <td>${badges}</td>
        <td>${escapeHtml(f.mitigation)}</td>
      </tr>`;
    }).join("");
  }

  function toMarkdown(report) {
    const lines = [
      "# n8n Migration Readiness & 3-Way TCO Report",
      `- Generated: ${report.generatedAt} (100% Local)`,
      `- Readiness Score: ${report.score}/100`,
      `- Recommendation: **${report.tco.recommendedOption === "n8n_cloud" ? "n8n Cloud" : "Self-Hosted BYOC"}** — ${report.tco.reason}`,
      "",
      "## 3-Way TCO",
      "| Platform | Tier | Units | Monthly | 12-Month |",
      "|---|---|---|---:|---:|",
      ...report.tco.estimates.map((e) => `| ${e.label} | ${e.tier} | ${e.units} | $${e.total.toFixed(2)} | $${(e.total * 12).toFixed(2)} |`),
      "",
      "## Step Findings",
      "| # | Step | n8n Node | Flags |",
      "|---:|---|---|---|",
      ...report.findings.map((f) => `| ${f.stepIndex} | ${f.stepTitle} | \`${f.n8nEquivalent}\` | ${f.flags.join(", ") || "none"} |`)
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

  // Wire UI events
  const runsSlider = document.getElementById("runsSlider");
  const runsValue = document.getElementById("runsValue");
  runsSlider.addEventListener("input", () => {
    runsValue.textContent = Number(runsSlider.value).toLocaleString();
    if (document.getElementById("workflowInput").value.trim()) analyzeAndRender();
  });
  document.getElementById("vpsCostInput").addEventListener("change", () => {
    if (document.getElementById("workflowInput").value.trim()) analyzeAndRender();
  });
  document.getElementById("complianceToggle").addEventListener("change", () => {
    if (document.getElementById("workflowInput").value.trim()) analyzeAndRender();
  });

  document.getElementById("analyzeBtn").addEventListener("click", analyzeAndRender);
  document.getElementById("loadSampleZapier").addEventListener("click", () => {
    document.getElementById("workflowInput").value = SAMPLES.zapier;
    analyzeAndRender();
  });
  document.getElementById("loadSampleMake").addEventListener("click", () => {
    document.getElementById("workflowInput").value = SAMPLES.make;
    analyzeAndRender();
  });
  document.getElementById("loadSampleText").addEventListener("click", () => {
    document.getElementById("workflowInput").value = SAMPLES.text;
    analyzeAndRender();
  });

  const dropZone = document.getElementById("dropZone");
  const fileInput = document.getElementById("fileInput");
  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      document.getElementById("workflowInput").value = String(reader.result || "");
      analyzeAndRender();
    };
    reader.readAsText(file);
  }
  fileInput.addEventListener("change", (e) => handleFile(e.target.files[0]));
  dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.classList.add("drag-over"); });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    if (e.dataTransfer && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
  });

  document.getElementById("copyMdBtn").addEventListener("click", () => {
    if (lastReport && navigator.clipboard) navigator.clipboard.writeText(toMarkdown(lastReport));
  });
  document.getElementById("downloadMdBtn").addEventListener("click", () => {
    if (lastReport) downloadFile("n8n-migration-report.md", toMarkdown(lastReport), "text/markdown");
  });
  document.getElementById("downloadJsonBtn").addEventListener("click", () => {
    if (lastReport) downloadFile("n8n-migration-report.json", JSON.stringify(lastReport, null, 2), "application/json");
  });

  const themeBtn = document.getElementById("themeToggle");
  themeBtn.addEventListener("click", () => {
    const html = document.documentElement;
    const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
    html.setAttribute("data-theme", next);
    themeBtn.textContent = next === "dark" ? "Light Mode" : "Dark Mode";
  });
})();
