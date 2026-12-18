export type SourcePlatform = "zapier" | "zapier-text" | "make";

export type RiskFlag =
  | "oauth_review_gate"
  | "polling_only_trap"
  | "pagination_risk"
  | "rate_limit_429_risk"
  | "http_fallback_required"
  | "idempotency_required";

export type StepRole = "trigger" | "action" | "filter" | "router" | "loop" | "delay";

export type ParityLevel = "full" | "partial" | "http_only" | "unknown";

export interface RiskDefinition {
  severity: "high" | "medium" | "low";
  label: string;
  summary: string;
}

export interface ConnectorRule {
  id: string;
  name: string;
  aliases: string[];
  n8nNode: string;
  n8nTriggerNode: string | null;
  parity: ParityLevel;
  defaultFlags: RiskFlag[];
  triggerFlags: RiskFlag[];
  actionFlags: RiskFlag[];
  notes: string;
  mitigation: string;
}

export interface ConnectorRuleset {
  version: string;
  updatedAt: string;
  description: string;
  riskDefinitions: Record<RiskFlag, RiskDefinition>;
  connectors: ConnectorRule[];
}

export interface ParsedStep {
  index: number;
  id: string;
  appRaw: string;
  actionRaw: string;
  title: string;
  role: StepRole;
  isBillableTask: boolean;
  isLoopMultiplier: boolean;
  notes?: string;
}

export interface ParsedWorkflow {
  id: string;
  name: string;
  platform: SourcePlatform;
  steps: ParsedStep[];
  loopCount: number;
  routerCount: number;
}

export interface StepFinding {
  workflowId: string;
  workflowName: string;
  stepIndex: number;
  stepTitle: string;
  appRaw: string;
  role: StepRole;
  matchedConnectorId: string | null;
  matchedConnectorName: string;
  n8nEquivalent: string;
  parity: ParityLevel;
  flags: RiskFlag[];
  effortHours: number;
  effortFactors: string[];
  notes: string;
  mitigation: string;
}

export interface TcoInput {
  monthlyRuns: number;
  zapierBillableSteps: number;
  makeBillableOps: number;
  avgLoopItems: number;
  hasComplianceNeed: boolean;
  vpsMonthlyCostUsd: number;
  opsHourlyValueUsd: number;
  monthlyOpsHours: number;
  agencyHourlyRateUsd?: number;
}

export interface PlatformTcoEstimate {
  platform: "zapier" | "make" | "n8n_cloud" | "self_hosted_byoc";
  label: string;
  tierName: string;
  billableUnitsPerMonth: number;
  unitLabel: string;
  monthlyInfraOrPlanUsd: number;
  monthlyOpsOverheadUsd: number;
  monthlyTotalUsd: number;
  annualTotalUsd: number;
  notes: string;
}

export interface TcoComparison {
  input: TcoInput;
  estimates: PlatformTcoEstimate[];
  recommendedOption: "n8n_cloud" | "self_hosted_byoc";
  cloudCeilingExceeded: boolean;
  stayOnCurrentSuggested: boolean;
  recommendationReason: string;
  annualSavingsVsZapierUsd: number;
  annualSavingsVsMakeUsd: number;
}

export interface EffortBreakdown {
  baseStepsHours: number;
  oauthGateHours: number;
  webhookTlsHours: number;
  refactorHours: number;
  httpFallbackHours: number;
}

export interface EffortEstimate {
  agencyHourlyRateUsd: number;
  estimatedHours: number;
  estimatedMigrationCostUsd: number;
  baselinePlatform: "zapier" | "make";
  monthlySavingsVsBaselineUsd: number;
  paybackMonths: number | null;
  paybackMonthsVsZapier: number | null;
  paybackMonthsVsMake: number | null;
  breakdown: EffortBreakdown;
}

export interface CutoverChecklistItem {
  id: string;
  category: "oauth" | "webhooks" | "data_model" | "resilience" | "cutover";
  severity: "critical" | "high" | "medium";
  title: string;
  rationale: string;
  affectedSteps: string[];
  verificationStep: string;
  triggered: boolean;
}

export interface ReportSummary {
  totalWorkflows: number;
  totalSteps: number;
  readinessScore: number;
  readinessGrade: "A" | "B" | "C" | "D";
  flagCounts: Record<RiskFlag, number>;
  unknownConnectors: string[];
  hasOAuthBlocker: boolean;
  hasIdempotencyRisk: boolean;
}

export interface MigrationReport {
  generatedAt: string;
  rulesetVersion: string;
  zeroTrustMode: true;
  workflows: ParsedWorkflow[];
  findings: StepFinding[];
  summary: ReportSummary;
  tco: TcoComparison;
  effort: EffortEstimate;
  cutoverChecklist: CutoverChecklistItem[];
}
