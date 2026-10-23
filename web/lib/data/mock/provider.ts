import type { DataProvider } from "../provider";
import type { StartupQuery, StartupDetail, StartupPatch, Startup, ToolInput, ScoringSettings, PipelineRun, PipelineMode, Tool } from "../../types";
import { VERTICALS, STAGES, OUTREACH_STATUSES } from "../../taxonomy";
import { DEFAULT_SCORING_SETTINGS } from "../../scoring";
export const DEFAULT_SETTINGS = DEFAULT_SCORING_SETTINGS;
// Empty until milestone 2. State is instance-local and every result is copied.
export class MockDataProvider implements DataProvider {
 private tools: Tool[] = [];
 private settings = structuredClone(DEFAULT_SETTINGS);
 private runs: PipelineRun[] = [];
 async listStartups(q: StartupQuery) { const page = Math.max(1, Math.floor(q.page || 1)); const pageSize = Math.min(100, Math.max(1, Math.floor(q.pageSize || 25))); return { items: [], total: 0, page, pageSize, totalPages: 0 }; }
 async getStartup(_id: string): Promise<StartupDetail | null> { return null; }
 async updateStartup(_id: string, _patch: StartupPatch): Promise<StartupDetail> { throw new Error("Startup not found"); }
 async unlockField(_id: string, _field: keyof Startup): Promise<StartupDetail> { throw new Error("Startup not found"); }
 async exportStartupsCsv(_q: StartupQuery) { return "id,name,vertical,stage,hqCity,hqState,hqCountry,priorityTier,priorityScore,outreachStatus\r\n"; }
 async getFilterOptions() { return { verticals: [], subHorizontals: [], stages: [...STAGES], sources: [], states: [], countries: [], outreachStatuses: [...OUTREACH_STATUSES] }; }
 async listTools() { return structuredClone(this.tools); }
 async upsertTool(input: ToolInput) { if (!input.name.trim()) throw new Error("Tool name is required"); if (input.id && !this.tools.some(t => t.id === input.id)) throw new Error("Tool not found"); const tool: Tool = { ...structuredClone(input), id: input.id ?? crypto.randomUUID() }; this.tools = [...this.tools.filter(t => t.id !== tool.id), tool]; return structuredClone(tool); }
 async deleteTool(id: string) { this.tools = this.tools.filter(t => t.id !== id); }
 async listSources() { return []; }
 async getScoringSettings() { return structuredClone(this.settings); }
 async updateScoringSettings(s: ScoringSettings) { const numbers = [...Object.values(s.weights), ...Object.values(s.verticalMultipliers), s.tierThresholds.high, s.tierThresholds.medium, ...Object.values(s.matchBlendWeights)]; if (numbers.some(n => !Number.isFinite(n) || n < 0) || s.tierThresholds.high > 100 || s.tierThresholds.medium >= s.tierThresholds.high || Math.abs(s.matchBlendWeights.rule + s.matchBlendWeights.llm - 1) > 0.000001 || Object.values(s.weights).reduce((a,b) => a+b,0) <= 0 || Object.values(s.verticalMultipliers).some(n => n > 1)) throw new Error("Invalid scoring settings"); this.settings = structuredClone(s); return this.getScoringSettings(); }
 async triggerPipelineRun(opts: { mode: PipelineMode; sourceIds?: string[] }) { if (opts.mode === "sources" && !opts.sourceIds?.length) throw new Error("Select at least one source"); if (opts.sourceIds?.length) throw new Error("Unknown source"); const run: PipelineRun = { id: crypto.randomUUID(), mode: opts.mode, status: "queued", triggeredAt: new Date().toISOString(), finishedAt: null, perSourceCounts: {}, errors: [], externalUrl: null }; this.runs.unshift(run); return structuredClone(run); }
 private advance(run: PipelineRun) { const elapsed = Date.now() - Date.parse(run.triggeredAt); if (elapsed >= 10000) { run.status = "succeeded"; run.finishedAt = new Date(Date.parse(run.triggeredAt) + 10000).toISOString(); } else if (elapsed >= 1000) run.status = "running"; return structuredClone(run); }
 async getPipelineRun(id: string) { const run = this.runs.find(r => r.id === id); if (!run) throw new Error("Pipeline run not found"); return this.advance(run); }
 async listPipelineRuns(limit = 20) { return this.runs.slice(0, Math.max(0, Math.floor(limit))).map(r => this.advance(r)); }
}
