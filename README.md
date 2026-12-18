# n8n Migration & Parity Workbench

**Zero-Trust Zapier & Make.com Diagnostic, OAuth-Gap Scanner & Honest 3-Way TCO Analyzer.**

Runs **100% locally** in your browser or Node.js CLI — zero network calls, zero API keys, zero telemetry, zero credential uploads.

---

## What It Catches Before You Migrate

Most "Zapier to n8n" checklists miss the operational traps that break production cutovers:

1. **OAuth App Review Gates (`oauth_review_gate`)**: Gmail restricted scopes (Google CASA verification), Meta Lead Ads (`leads_retrieval` App Review), Salesforce Connected Apps.
2. **Polling-Only Traps (`polling_only_trap`)**: Triggers without native push webhooks (Gmail, Google Sheets, Notion, Airtable) that burn API quota and risk duplicates.
3. **429 Burst & Pagination Traps (`rate_limit_429_risk`, `pagination_risk`)**: Airtable's 5 req/s cap, Google Sheets 60 req/min limit, HubSpot/Slack burst limits, and capped search pages.
4. **Missing Idempotency (`idempotency_required`)**: Stripe, Shopify, HubSpot, and Salesforce mutations that double-charge or duplicate records on webhook retries without an upstream `event.id` / `Idempotency-Key`.
5. **Honest 3-Way TCO (`Zapier vs. Make vs. n8n Cloud vs. Self-Hosted BYOC`)**:
   - Accounts for Zapier/Make step & loop task multipliers vs. n8n's per-execution billing.
   - **Explicitly recommends n8n Cloud** when low monthly volume (< 10k runs) and zero data-residency needs make self-hosting negative ROI once TLS, Postgres backups, and CVE patching are factored in.

---

## ASCII Preview

```text
+-----------------------------------------------------------------------------+
| n8n Migration & Parity Workbench      [100% Local • Zero Network Calls]     |
+-----------------------------------------------------------------------------+
| Drop Zapier/Make JSON or Paste Steps:                                       |
|   1. Typeform - New Form Entry                                              |
|   2. Filter - Qualified Budget >= $5,000                                    |
|   3. HubSpot - Create or Update Contact   [429 RISK] [IDEMPOTENCY]          |
|   4. Stripe - Create Draft Invoice        [IDEMPOTENCY]                     |
|   5. Gmail - Send Welcome Email           [OAUTH REVIEW GATE]               |
+-----------------------------------------------------------------------------+
| Honest Recommendation: n8n Cloud ($26/mo Starter) beats Self-Hosted BYOC    |
| at 2,500 runs/mo (saves $2,000+/yr vs Zapier Team without ops overhead).    |
+-----------------------------------------------------------------------------+
```

---

## Quickstart

### Option 1: Zero-Trust Static Web UI (Zero Build Required)

Open `web/index.html` directly in any browser, or serve `web/` on GitHub Pages / Cloudflare Pages:

- Drag & drop a Zapier JSON export, Make.com blueprint JSON, or paste a numbered step list (`1. Typeform - New Entry`).
- Adjust monthly runs, VPS cost, and compliance/residency toggle.
- Export the report as `.md` or `.json`.

### Option 2: CLI (Node.js >= 20)

```bash
npm install
npm run build

# Analyze a Zapier JSON export
node dist/src/cli.js --input examples/zapier-lead-to-crm-billing.json --runs 5000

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
│   │   ├── types.ts             # Core types
│   │   ├── rules.ts             # Connector matching & risk flag evaluator
│   │   ├── parse-zapier.ts      # Zapier JSON + pasted step-list fallback parser
│   │   ├── parse-make.ts        # Make.com blueprint parser (routers & iterators)
│   │   ├── tco-3way.ts          # Honest 3-way TCO & ROI calculator
│   │   ├── report.ts            # JSON + Markdown report generator
│   │   └── index.ts             # Unified analyzer entry point
│   └── cli.ts                   # Zero-dependency Node CLI
├── web/
│   ├── index.html               # Static single-page app (GitHub/Cloudflare Pages ready)
│   ├── styles.css               # Dark/light responsive theme
│   └── app.js                   # 100% client-side analyzer
├── examples/                    # 3 sample fixtures (Zapier JSON, Make JSON, Pasted Steps)
├── tests/                       # Node built-in test runner suite
└── .github/workflows/ci.yml     # Automated build + test CI
```

---

## License

MIT — see [LICENSE](./LICENSE).
