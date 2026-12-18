import { ParsedStep, ParsedWorkflow, StepRole } from "./types.js";

interface RawZapierNode {
  id?: string | number;
  type_of?: string;
  type?: string;
  selected_api?: string;
  app?: string | { title?: string; slug?: string; key?: string };
  action?: string;
  title?: string;
  label?: string;
  params?: Record<string, unknown>;
}

interface RawZapierZap {
  id?: string | number;
  title?: string;
  name?: string;
  steps?: RawZapierNode[];
  nodes?: Record<string, RawZapierNode>;
}

function inferZapierRole(
  index: number,
  appRaw: string,
  actionRaw: string,
  typeOf?: string
): StepRole {
  const typeLower = (typeOf ?? "").trim().toLowerCase();
  const combined = `${appRaw} ${actionRaw}`.toLowerCase();
  if (
    index === 0 ||
    typeLower === "read" ||
    typeLower === "trigger" ||
    /\btrigger\b/.test(combined)
  ) {
    return "trigger";
  }
  if (combined.includes("filter")) {
    return "filter";
  }
  if (combined.includes("path") || combined.includes("branch")) {
    return "router";
  }
  if (combined.includes("loop")) {
    return "loop";
  }
  if (combined.includes("delay") || combined.includes("wait")) {
    return "delay";
  }
  return "action";
}

function isNonBillableZapierStep(
  role: StepRole,
  appRaw: string,
  actionRaw: string
): boolean {
  if (role === "trigger" || role === "filter" || role === "router") {
    return true;
  }
  const combined = `${appRaw} ${actionRaw}`.toLowerCase();
  return /\bformatter\b/.test(combined);
}

function extractAppString(node: RawZapierNode): string {
  if (typeof node.app === "string" && node.app.trim()) {
    return node.app.trim();
  }
  if (node.app && typeof node.app === "object") {
    return node.app.slug || node.app.key || node.app.title || "unknown";
  }
  if (typeof node.selected_api === "string" && node.selected_api.trim()) {
    // e.g. "SlackAPI@1.0.0" or "GoogleSheetsV2CLIAPI@2.1.0"
    return node.selected_api
      .replace(/@[\d.]+$/, "")
      .replace(/(CLI)?API$/i, "")
      .trim();
  }
  if (typeof node.title === "string" && node.title.includes(":")) {
    return node.title.split(":")[0].trim();
  }
  return "unknown";
}

function parseZapierStepList(
  rawNodes: RawZapierNode[],
  workflowId: string,
  workflowName: string
): ParsedWorkflow {
  const steps: ParsedStep[] = [];
  let loopCount = 0;
  let routerCount = 0;

  rawNodes.forEach((node, idx) => {
    const appRaw = extractAppString(node);
    const actionRaw =
      node.action || node.title || node.label || node.type || "step";
    const role = inferZapierRole(idx, appRaw, actionRaw, node.type_of || node.type);

    if (role === "loop") loopCount += 1;
    if (role === "router") routerCount += 1;

    // In Zapier, triggers, Filters, Paths, and Formatter consume 0 billable tasks
    const isBillableTask = !isNonBillableZapierStep(role, appRaw, actionRaw);

    steps.push({
      index: idx + 1,
      id: String(node.id ?? idx + 1),
      appRaw,
      actionRaw,
      title: node.title || node.label || `${appRaw} - ${actionRaw}`,
      role,
      isBillableTask,
      isLoopMultiplier: role === "loop",
    });
  });

  return {
    id: workflowId,
    name: workflowName,
    platform: "zapier",
    steps,
    loopCount,
    routerCount,
  };
}

export function parseZapierJson(raw: unknown): ParsedWorkflow[] {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid Zapier JSON: expected an object or array.");
  }

  const record = raw as Record<string, unknown>;
  let zaps: RawZapierZap[] = [];

  if (Array.isArray(raw)) {
    zaps = raw as RawZapierZap[];
  } else if (Array.isArray(record.zaps)) {
    zaps = record.zaps as RawZapierZap[];
  } else if (Array.isArray(record.steps) || (record.nodes && typeof record.nodes === "object")) {
    zaps = [record as unknown as RawZapierZap];
  } else {
    throw new Error(
      "Unrecognized Zapier JSON structure: expected 'zaps', 'steps', or 'nodes'."
    );
  }

  return zaps.map((zap, idx) => {
    const workflowId = String(zap.id ?? `zap-${idx + 1}`);
    const workflowName = zap.title || zap.name || `Zapier Workflow #${idx + 1}`;

    let rawNodes: RawZapierNode[] = [];
    if (Array.isArray(zap.steps)) {
      rawNodes = zap.steps;
    } else if (zap.nodes && typeof zap.nodes === "object") {
      rawNodes = Object.values(zap.nodes).sort((a, b) => {
        const aNum = Number(a.id ?? 0);
        const bNum = Number(b.id ?? 0);
        return aNum - bNum;
      });
    }

    return parseZapierStepList(rawNodes, workflowId, workflowName);
  });
}

/**
 * Fallback parser for users on Zapier plans without JSON export.
 * Accepts numbered/bulleted lines or arrow-separated step lists:
 *   1. Typeform - New Entry
 *   2. Filter - Only qualified leads
 *   3. HubSpot - Create or Update Contact
 *   4. Slack - Send Channel Message
 */
export function parseZapierText(
  text: string,
  workflowName = "Pasted Zapier Workflow"
): ParsedWorkflow[] {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error("Pasted step list is empty.");
  }

  let lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

  if (lines.length === 1 && /(?:->|→)/.test(lines[0])) {
    lines = lines[0]
      .split(/\s*(?:->|→)\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
  }

  const steps: ParsedStep[] = [];
  let loopCount = 0;
  let routerCount = 0;

  lines.forEach((rawLine, idx) => {
    const cleaned = rawLine
      .replace(/^\d+[.)]\s*/, "")
      .replace(/^[-*•]\s*/, "")
      .replace(/^(?:trigger|action|step\s*\d+)\s*:\s*/i, "")
      .trim();

    let appRaw = cleaned;
    let actionRaw = "step";

    const sepMatch = cleaned.match(/^([^:–—-]+?)\s*(?::|–|—|-)\s*(.+)$/);
    if (sepMatch) {
      appRaw = sepMatch[1].trim();
      actionRaw = sepMatch[2].trim();
    }

    const role = inferZapierRole(idx, appRaw, actionRaw);
    if (role === "loop") loopCount += 1;
    if (role === "router") routerCount += 1;

    steps.push({
      index: idx + 1,
      id: `text-step-${idx + 1}`,
      appRaw,
      actionRaw,
      title: cleaned,
      role,
      isBillableTask: !isNonBillableZapierStep(role, appRaw, actionRaw),
      isLoopMultiplier: role === "loop",
    });
  });

  return [
    {
      id: "zapier-text-1",
      name: workflowName,
      platform: "zapier-text",
      steps,
      loopCount,
      routerCount,
    },
  ];
}
