import { ParsedStep, ParsedWorkflow, StepRole } from "./types.js";

interface MakeModule {
  id?: number | string;
  module?: string;
  metadata?: {
    designer?: {
      name?: string;
    };
  };
  routes?: Array<{
    flow?: MakeModule[];
  }>;
  filter?: {
    name?: string;
  };
}

interface MakeBlueprint {
  name?: string;
  flow?: MakeModule[];
}

function inferMakeRole(
  isFirst: boolean,
  appRaw: string,
  actionRaw: string,
  fullModule: string
): StepRole {
  const lower = fullModule.toLowerCase();
  if (lower.includes("basicrouter") || lower.includes("router")) {
    return "router";
  }
  if (
    lower.includes("basicfeeder") ||
    lower.includes("iterator") ||
    lower.includes("aggregator")
  ) {
    return "loop";
  }
  if (lower.includes("sleep") || lower.includes("delay")) {
    return "delay";
  }
  if (
    isFirst ||
    lower.includes("watch") ||
    lower.includes("trigger") ||
    lower.includes("customwebhook") ||
    appRaw.toLowerCase() === "gateway"
  ) {
    return "trigger";
  }
  if (actionRaw.toLowerCase().includes("filter")) {
    return "filter";
  }
  return "action";
}

function isMakeErrorHandler(fullModule: string): boolean {
  const lower = fullModule.toLowerCase();
  return (
    lower.includes("error") ||
    lower.includes("builtin:ignore") ||
    lower.includes("builtin:rollback") ||
    lower.includes("builtin:resume") ||
    lower.includes("builtin:commit") ||
    lower.includes("builtin:break")
  );
}

function flattenMakeFlow(
  modules: MakeModule[],
  collector: ParsedStep[],
  counters: { loopCount: number; routerCount: number }
): void {
  for (const mod of modules) {
    const fullModule = mod.module || "unknown:unknown";
    const [rawApp, ...rest] = fullModule.split(":");
    const appRaw = rawApp || "unknown";
    const actionRaw = rest.join(":") || fullModule;
    const isFirst = collector.length === 0;
    const role = inferMakeRole(isFirst, appRaw, actionRaw, fullModule);

    if (role === "loop") counters.loopCount += 1;
    if (role === "router") counters.routerCount += 1;

    const displayName =
      mod.metadata?.designer?.name || `${appRaw}: ${actionRaw}`;
    // In Make.com Core credit model, Routers and Error Handlers consume 0 credits
    const isBillableTask = role !== "router" && !isMakeErrorHandler(fullModule);

    collector.push({
      index: collector.length + 1,
      id: String(mod.id ?? collector.length + 1),
      appRaw,
      actionRaw,
      title: displayName,
      role,
      isBillableTask,
      isLoopMultiplier: role === "loop",
      notes: mod.filter?.name ? `Route filter: ${mod.filter.name}` : undefined,
    });

    if (Array.isArray(mod.routes)) {
      for (const route of mod.routes) {
        if (Array.isArray(route.flow)) {
          flattenMakeFlow(route.flow, collector, counters);
        }
      }
    }
  }
}

export function parseMakeBlueprint(raw: unknown): ParsedWorkflow[] {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid Make blueprint JSON: expected an object.");
  }

  const blueprint = raw as MakeBlueprint;
  if (!Array.isArray(blueprint.flow)) {
    throw new Error(
      "Unrecognized Make blueprint JSON: missing top-level 'flow' array."
    );
  }

  const steps: ParsedStep[] = [];
  const counters = { loopCount: 0, routerCount: 0 };
  flattenMakeFlow(blueprint.flow, steps, counters);

  return [
    {
      id: "make-blueprint-1",
      name: blueprint.name || "Make.com Blueprint",
      platform: "make",
      steps,
      loopCount: counters.loopCount,
      routerCount: counters.routerCount,
    },
  ];
}
