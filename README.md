# n8n Migration & Parity Workbench (v1.1)

**Zero-Trust Zapier & Make.com Diagnostic, OAuth-Gap Scanner, Effort/Payback Estimator & Honest 3-Way TCO Analyzer.**

- **Live Demo (Cloudflare Workers):** https://n8n-migration-workbench.aum-j-vasava.workers.dev
- **Runs 100% locally** in your browser or Node.js CLI — zero network calls, zero API keys, zero telemetry, zero credential uploads.

---

## What's New in v1.1

- **Verified December 2026 Pricing Tiers:**
  - **Zapier Professional:** Free (100 tasks), 750 = `$19.99/mo`, 2k = `$49/mo`, 5k = `$89/mo`, 10k = `$129/mo`, 20k = `$189/mo`, 50k = `$289/mo`, 100k = `$489/mo` (Triggers, Filters, Paths & Formatter = `0` billable tasks).
  - **Make.com Core (credit-based):** Free (1k credits), 10k = `$12/mo`, 20k = `$21/mo`, 40k = `$38/mo`, 80k = `$72/mo`, 150k = `$129/mo`, 300k = `$237/mo` (Routers & Error Handlers = `0` credits).
  - **n8n Cloud:** Starter = `$20/mo` (2,500 execs), Pro 10k = `$50/mo` (10,000 execs), Pro 50k = `$120/mo` (50,000 execs self-serve ceiling; above 50k recommends Self-Hosted BYOC or Enterprise).
  - **Self-Hosted BYOC:** User-adjustable VPS cost + backup & monthly ops maintenance buffer, preserving the honest low-volume check (`<20k` tasks/mo with zero compliance residency favors n8n Cloud or staying put).
- **Deterministic Migration Effort & Payback Estimator:** Transparent step-level hour weights (`0.5h` base, `+0.5h` OAuth gate, `+1.0h` webhook/TLS trigger, `+1.5h` branching/looping/code refactor, `+2.5h` HTTP fallback) with editable agency hourly rate (`$100/hr` default) and payback months calculation.
- **Cutover & Webhook Verification Checklist:** Automatically surfaces the 4 silent traps (OAuth re-auth, public HTTPS/TLS webhook repointing, Make Iterator/Aggregator -> n8n item-array stream checks, and idempotency/429 backoff on billing/CRM writes).
- **Studio-Grade Offline Web UI:** Swiss Technical Paper light default + Neutral Carbon dark toggle, pure SVG step-by-step flow mapper, pure-CSS 3-way TCO bar comparison, inline SVG 12-month cumulative breakeven curve, and white-label `@media print` client PDF dossier.

---

## What It Catches Before You Migrate

1. **OAuth App Review Gates (`oauth_review_gate`)**: Gmail restricted scopes (Google CASA verification), Meta Lead Ads (`leads_retrieval` App Review), Salesforce Connected Apps.
2. **Polling-Only Traps (`polling_only_trap`)**: Triggers without native push webhooks (Gmail, Google Sheets, Notion, Airtable) that burn API quota and risk duplicates.
3. **429 Burst & Pagination Traps (`rate_limit_429_risk`, `pagination_risk`)**: Airtable's 5 req/s cap, Google Sheets 60 req/min limit, HubSpot/Slack burst limits, and capped search pages.
4. **Missing Idempotency (`idempotency_required`)**: Stripe, Shopify, HubSpot, and Salesforce mutations that double-charge or duplicate records on webhook retries without an upstream `event.id` / `Idempotency-Key`.
5. **Honest 3-Way TCO (`Zapier vs. Make vs. n8n Cloud vs. Self-Hosted BYOC`)**: Accounts for Zapier/Make step & loop task multipliers vs. n8n's per-execution billing, and refuses to over-recommend self-hosting when low volume makes n8n Cloud (or staying put) higher ROI.

---

## Quickstart

### Option 1: Zero-Trust Static Web UI (Zero Build Required)

Open `web/index.html` directly in any browser, use the live Cloudflare demo at https://n8n-migration-workbench.aum-j-vasava.workers.dev, or serve `web/` on GitHub Pages / Cloudflare Workers:

- Drop a Zapier JSON export, Make.com blueprint JSON, or paste a numbered step list (`1. Typeform - New Entry`).
- Adjust monthly runs, VPS cost, agency hourly rate, compliance/residency toggle, and optional white-label `Prepared By` / `Prepared For` dossier fields.
- Print directly to a client-ready PDF (`Print / PDF`), copy the executive brief, or export `.md` / `.json`.

### Option 2: CLI (Node.js >= 20)

```bash
npm install
npm run build

# Analyze a Zapier JSON export
node dist/src/cli.js --input examples/zapier-lead-to-crm-billing.json --runs 5000 --hourly-rate 100

# Analyze a Make.com blueprint with compliance residency flag
node dist/src/cli.js --input examples/make-ecommerce-sync.json --runs 15000 --compliance

# Analyze a pasted step list and output JSON
node dist/src/cli.js --input examples/zapier-pasted-steps.txt --format json
```

### Run Tests

```bash
npm test
```

---

## Repository Structure

```text
n8n-migration-workbench/
├── rules/
│   └── connectors.json          # Deterministic connector parity & risk ruleset
├── src/
│   ├── analyzer/
│   │   ├── types.ts             # Core types (parity, TCO, effort, checklist)
│   │   ├── rules.ts             # Connector matching, risk flags & effort weights
│   │   ├── parse-zapier.ts      # Zapier JSON + pasted step-list fallback parser
│   │   ├── parse-make.ts        # Make.com blueprint parser (routers & iterators)
│   │   ├── tco-3way.ts          # Dec 2026 3-way TCO & honest ROI calculator
│   │   ├── checklist.ts         # 4-trap cutover & webhook checklist generator
│   │   ├── report.ts            # Effort/payback, JSON & Markdown report builder
│   │   └── index.ts             # Unified analyzer entry point
│   └── cli.ts                   # Zero-dependency Node CLI
├── web/
│   ├── index.html               # Offline studio split-pane workbench
│   ├── styles.css               # Swiss Technical Paper light / Carbon dark + print CSS
│   └── app.js                   # 100% client-side analyzer + pure SVG/CSS charts
├── examples/                    # 3 sample fixtures (Zapier JSON, Make JSON, Pasted Steps)
├── tests/                       # Node built-in test runner suite
└── .github/workflows/ci.yml     # Automated build + test CI
```

---

## License

MIT — see [LICENSE](./LICENSE).
