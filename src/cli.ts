#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  analyzeInput,
  ConnectorRuleset,
  formatReportMarkdown,
  TcoInput,
} from "./analyzer/index.js";

interface CliOptions {
  inputPath?: string;
  outPath?: string;
  format: "md" | "json";
  monthlyRuns?: number;
  hasComplianceNeed: boolean;
  vpsMonthlyCostUsd?: number;
  agencyHourlyRateUsd?: number;
}

function printUsage(): void {
  console.log(`n8n-migrate-check — 100% Local Zapier/Make Diagnostic & 3-Way TCO Analyzer

Usage:
  n8n-migrate-check --input <file.json|steps.txt> [options]

Options:
  -i, --input <path>       Path to Zapier JSON, Make Blueprint JSON, or pasted steps .txt
  -r, --runs <number>      Monthly workflow runs (default: 2500)
  -f, --format <md|json>   Output format (default: md)
  -o, --out <path>         Write output to file instead of stdout
      --compliance         Flag strict data-residency/compliance requirement (favors BYOC)
      --vps-cost <number>  Monthly VPS cost USD for BYOC calculation (default: 8)
      --hourly-rate <num>  Agency hourly rate USD for migration effort/payback (default: 100)
  -h, --help               Show this help message
`);
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    format: "md",
    hasComplianceNeed: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      printUsage();
      process.exit(0);
    } else if (arg === "-i" || arg === "--input") {
      opts.inputPath = argv[++i];
    } else if (arg === "-o" || arg === "--out") {
      opts.outPath = argv[++i];
    } else if (arg === "-f" || arg === "--format") {
      const fmt = argv[++i];
      if (fmt === "json" || fmt === "md") {
        opts.format = fmt;
      } else {
        throw new Error(`Unsupported format '${fmt}'. Use 'md' or 'json'.`);
      }
    } else if (arg === "-r" || arg === "--runs") {
      opts.monthlyRuns = Number(argv[++i]);
    } else if (arg === "--compliance") {
      opts.hasComplianceNeed = true;
    } else if (arg === "--vps-cost") {
      opts.vpsMonthlyCostUsd = Number(argv[++i]);
    } else if (arg === "--hourly-rate") {
      opts.agencyHourlyRateUsd = Number(argv[++i]);
    } else if (!arg.startsWith("-") && !opts.inputPath) {
      opts.inputPath = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

function loadRuleset(): ConnectorRuleset {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(__dirname, "../../rules/connectors.json"),
    resolve(__dirname, "../../../rules/connectors.json"),
    resolve(process.cwd(), "rules/connectors.json"),
  ];

  for (const candidate of candidates) {
    try {
      const raw = readFileSync(candidate, "utf8");
      return JSON.parse(raw) as ConnectorRuleset;
    } catch {
      // try next path
    }
  }

  throw new Error("Could not locate rules/connectors.json");
}

function main(): void {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.inputPath) {
    printUsage();
    process.exit(1);
  }

  const rawInput = readFileSync(resolve(process.cwd(), opts.inputPath), "utf8");
  const ruleset = loadRuleset();

  const tcoOverrides: Partial<TcoInput> = {
    hasComplianceNeed: opts.hasComplianceNeed,
  };
  if (typeof opts.monthlyRuns === "number" && !Number.isNaN(opts.monthlyRuns)) {
    tcoOverrides.monthlyRuns = opts.monthlyRuns;
  }
  if (
    typeof opts.vpsMonthlyCostUsd === "number" &&
    !Number.isNaN(opts.vpsMonthlyCostUsd)
  ) {
    tcoOverrides.vpsMonthlyCostUsd = opts.vpsMonthlyCostUsd;
  }
  if (
    typeof opts.agencyHourlyRateUsd === "number" &&
    !Number.isNaN(opts.agencyHourlyRateUsd)
  ) {
    tcoOverrides.agencyHourlyRateUsd = opts.agencyHourlyRateUsd;
  }

  const report = analyzeInput(rawInput, ruleset, tcoOverrides);
  const output =
    opts.format === "json"
      ? JSON.stringify(report, null, 2)
      : formatReportMarkdown(report);

  if (opts.outPath) {
    writeFileSync(resolve(process.cwd(), opts.outPath), output, "utf8");
    console.error(`Report written to ${opts.outPath}`);
  } else {
    console.log(output);
  }
}

try {
  main();
} catch (error) {
  console.error(
    `Error: ${error instanceof Error ? error.message : String(error)}`
  );
  process.exit(1);
}
