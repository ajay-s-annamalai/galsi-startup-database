import type { STAGES, OUTREACH_STATUSES, Vertical } from "./taxonomy";
export type Stage = typeof STAGES[number];
export type OutreachStatus = typeof OUTREACH_STATUSES[number];
export type PriorityTier = "high" | "medium" | "low";
export interface Startup {
 id: string; name: string; website: string | null; domain: string | null; logoUrl: string | null;
 descriptionShort: string; descriptionLong: string; hqCity: string | null; hqState: string | null; hqCountry: string | null;
 lat: number | null; lng: number | null; vertical: Vertical | null; subHorizontal: string | null; stage: Stage;
 lastFundingDate: string | null; employeeCountMin: number | null; employeeCountMax: number | null;
 isLifeSciences: boolean; lifeSciencesConfidence: number; priorityScore: number; priorityTier: PriorityTier;
 outreachStatus: OutreachStatus; notes: string; lockedFields: string[]; createdAt: string; updatedAt: string; lastScrapedAt: string | null;
}
export interface StartupSourceLink { sourceId: string; sourceName: string; sourceProfileUrl: string; cohortOrYear: string | null; rawTags: string[]; firstSeenAt: string; lastSeenAt: string }
export interface Contact { id: string; name: string; title: string | null; email: string | null; phone: string | null; linkedinUrl: string | null; sourceUrl: string; isFounder: boolean }
export type Audience = "startup" | "venture_builder" | "pharma_medtech" | "tech_transfer";
export interface Tool { id: string; name: string; description: string; audience: Audience; idealStages: Stage[]; idealVerticals: Vertical[]; keywords: string[]; active: boolean }
export type ToolInput = Omit<Tool, "id"> & { id?: string };
export interface ToolMatch { toolId: string; toolName: string; score: number; reason: string; matchedAt: string }
export type RunStatus = "queued" | "running" | "succeeded" | "failed";
export interface Source { id: string; name: string; university: string; url: string; kind: "accelerator" | "incubator" | "tech_transfer" | "venture_fund"; lastRunAt: string | null; lastStatus: RunStatus | null; lastCount: number; isManualSeed: boolean; notes: string }
export interface SourceWithHealth extends Source { errors: string[] }
export type ScoreFactor = "stageFit" | "bestToolMatch" | "verticalFit" | "teamSizeFit" | "fundingRecency" | "reachability";
export interface ScoringSettings { weights: Record<ScoreFactor, number>; tierThresholds: { high: number; medium: number }; verticalMultipliers: Record<Vertical, number>; matchBlendWeights: { rule: number; llm: number } }
export interface ScoreBreakdown { factor: ScoreFactor; normalized: number; weight: number; contribution: number }
export interface StartupRow extends Startup { sources: StartupSourceLink[]; topToolMatch: ToolMatch | null; primaryFounder: Contact | null }
export interface StartupDetail extends Startup { sources: StartupSourceLink[]; contacts: Contact[]; matches: ToolMatch[]; scoreBreakdown: ScoreBreakdown[] }
export type StartupPatch = Partial<Pick<Startup, "name" | "website" | "domain" | "logoUrl" | "descriptionShort" | "descriptionLong" | "hqCity" | "hqState" | "hqCountry" | "lat" | "lng" | "vertical" | "subHorizontal" | "stage" | "lastFundingDate" | "employeeCountMin" | "employeeCountMax" | "isLifeSciences" | "outreachStatus" | "notes">>;
export type StartupSortKey = "name" | "vertical" | "stage" | "hqCity" | "employeeCountMax" | "priorityScore" | "outreachStatus" | "updatedAt";
export interface StartupQuery { search?: string; verticals?: Vertical[]; subHorizontals?: string[]; stages?: Stage[]; sourceIds?: string[]; priorityTiers?: PriorityTier[]; states?: string[]; countries?: string[]; outreachStatuses?: OutreachStatus[]; lifeSciencesOnly?: boolean; sortBy?: StartupSortKey; sortDirection?: "asc" | "desc"; page?: number; pageSize?: number }
export interface Paginated<T> { items: T[]; total: number; page: number; pageSize: number; totalPages: number }
export interface FilterOptions { verticals: Vertical[]; subHorizontals: string[]; stages: Stage[]; sources: { id: string; name: string }[]; states: string[]; countries: string[]; outreachStatuses: OutreachStatus[] }
export type PipelineMode = "all" | "sources" | "rematch";
export interface PipelineRun { id: string; mode: PipelineMode; status: RunStatus; triggeredAt: string; finishedAt: string | null; perSourceCounts: Record<string, number>; errors: { sourceId: string; message: string }[]; externalUrl: string | null }
