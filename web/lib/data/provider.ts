import type { StartupQuery, Paginated, StartupRow, StartupDetail, StartupPatch, Startup, FilterOptions, Tool, ToolInput, SourceWithHealth, ScoringSettings, PipelineRun, PipelineMode } from "../types";
export interface DataProvider {
 listStartups(q: StartupQuery): Promise<Paginated<StartupRow>>;
 getStartup(id: string): Promise<StartupDetail | null>;
 updateStartup(id: string, patch: StartupPatch): Promise<StartupDetail>;
 unlockField(id: string, field: keyof Startup): Promise<StartupDetail>;
 exportStartupsCsv(q: StartupQuery): Promise<string>;
 getFilterOptions(): Promise<FilterOptions>;
 listTools(): Promise<Tool[]>;
 upsertTool(tool: ToolInput): Promise<Tool>;
 deleteTool(id: string): Promise<void>;
 listSources(): Promise<SourceWithHealth[]>;
 getScoringSettings(): Promise<ScoringSettings>;
 updateScoringSettings(s: ScoringSettings): Promise<ScoringSettings>;
 triggerPipelineRun(opts: { mode: PipelineMode; sourceIds?: string[] }): Promise<PipelineRun>;
 getPipelineRun(id: string): Promise<PipelineRun>;
 listPipelineRuns(limit?: number): Promise<PipelineRun[]>;
}
