import type { Contact, PriorityTier, ScoreBreakdown, ScoreFactor, ScoringSettings, Startup, ToolMatch } from "./types";
import { VERTICALS } from "./taxonomy";
export const DEFAULT_SCORING_SETTINGS: ScoringSettings = {
  weights: { stageFit: 30, bestToolMatch: 25, verticalFit: 15, teamSizeFit: 10, fundingRecency: 10, reachability: 10 },
  tierThresholds: { high: 70, medium: 45 },
  verticalMultipliers: Object.fromEntries(Object.keys(VERTICALS).map(v => [v, ["Digital Tech", "Other (Environmental)"].includes(v) ? 0 : 1])) as ScoringSettings["verticalMultipliers"],
  matchBlendWeights: { rule: 0.4, llm: 0.6 },
};
const STAGE_FIT = { pre_seed: 1, seed: 1, seed_extension: 0.9, series_a: 0.6, series_b_plus: 0.2, grant_funded: 0.7, unknown: 0.5 };
const clamp = (n: number) => Math.min(1, Math.max(0, n));
/** Pure and deterministic for an explicit asOf; employee midpoint represents a range. */
export function scoreStartup(startup: Startup, contacts: Contact[], matches: ToolMatch[], settings: ScoringSettings, asOf: Date): { total: number; tier: PriorityTier; breakdown: ScoreBreakdown[] } {
  const values = [startup.employeeCountMin, startup.employeeCountMax].filter((n): n is number => n !== null);
  const team = values.length ? values.reduce((a,b) => a+b, 0) / values.length : null;
  const date = startup.lastFundingDate ? new Date(startup.lastFundingDate) : null;
  let recency = 0.4;
  if (date && Number.isFinite(date.getTime())) {
    const year = new Date(asOf); year.setUTCFullYear(year.getUTCFullYear()-1);
    const twoYears = new Date(asOf); twoYears.setUTCFullYear(twoYears.getUTCFullYear()-2);
    recency = date >= year ? 1 : date >= twoYears ? 0.6 : 0.2;
  }
  const founders = contacts.filter(c => c.isFounder);
  const normalized: Record<ScoreFactor, number> = {
    stageFit: STAGE_FIT[startup.stage],
    bestToolMatch: clamp(Math.max(0, ...matches.map(m => m.score)) / 100),
    verticalFit: startup.vertical ? clamp(settings.verticalMultipliers[startup.vertical]) : 0.5,
    teamSizeFit: team === null ? 0.5 : team >= 2 && team <= 25 ? 1 : team > 25 && team <= 75 ? 0.6 : 0.2,
    fundingRecency: recency,
    reachability: founders.some(c => c.email?.trim()) ? 1 : founders.some(c => c.name.trim()) ? 0.5 : 0,
  };
  const sum = Object.values(settings.weights).reduce((a,b) => a+b, 0);
  if (!Number.isFinite(sum) || sum <= 0) throw new Error("Invalid scoring weights");
  const breakdown = (Object.keys(normalized) as ScoreFactor[]).map(factor => {
    const weight = settings.weights[factor] / sum * 100;
    return { factor, normalized: normalized[factor], weight, contribution: normalized[factor] * weight };
  });
  const total = Math.round(Math.min(100, Math.max(0, breakdown.reduce((n,b) => n+b.contribution,0))) * 100) / 100;
  return { total, tier: total >= settings.tierThresholds.high ? "high" : total >= settings.tierThresholds.medium ? "medium" : "low", breakdown };
}
