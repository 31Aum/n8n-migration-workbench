import { parseMakeBlueprint } from "./parse-make.js";
import { parseZapierJson, parseZapierText } from "./parse-zapier.js";
import { buildMigrationReport, formatReportMarkdown } from "./report.js";
import { ConnectorRuleset, MigrationReport, ParsedWorkflow, TcoInput } from "./types.js";

export * from "./types.js";
export * from "./rules.js";
export * from "./parse-zapier.js";
export * from "./parse-make.js";
export * from "./tco-3way.js";
export * from "./checklist.js";
export * from "./report.js";

export function detectAndParseWorkflows(rawInput: string | unknown): ParsedWorkflow[] {
  if (typeof rawInput === "string") {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      throw new Error("Input is empty.");
    }
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      const parsedJson = JSON.parse(trimmed) as unknown;
      return detectAndParseWorkflows(parsedJson);
    }
    return parseZapierText(trimmed);
  }

  if (rawInput && typeof rawInput === "object") {
    const record = rawInput as Record<string, unknown>;
    if (Array.isArray(record.flow)) {
      return parseMakeBlueprint(rawInput);
    }
    return parseZapierJson(rawInput);
  }

  throw new Error("Unsupported input type.");
}

export function analyzeInput(
  rawInput: string | unknown,
  ruleset: ConnectorRuleset,
  tcoOverrides?: Partial<TcoInput>
): MigrationReport {
  const workflows = detectAndParseWorkflows(rawInput);
  return buildMigrationReport(workflows, ruleset, tcoOverrides);
}

export { formatReportMarkdown };
