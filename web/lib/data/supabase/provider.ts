import "server-only";
import { z } from "zod";
import type { DataProvider } from "../provider";
import type { StartupQuery, StartupDetail, StartupRow, StartupPatch, Startup, ToolInput, ScoringSettings, PipelineMode, PipelineRun, FilterOptions } from "../../types";
import { STAGES, OUTREACH_STATUSES } from "../../taxonomy";
import { scoreStartup } from "../../scoring";
import { detailSchema, toolSchema, toolInputSchema, settingsSchema, querySchema, patchSchema, sourceSchema, runSchema, startupSchema, validateStartupRelations } from "../validation";
import { DatabaseClient, toSnake, type SupabaseConfig } from "./client";
export interface PipelineDispatch { (run: PipelineRun, sourceIds: string[]): Promise<void> }
const snapshotSchema = z.object({ revision:z.number(), settings:settingsSchema, startups:z.array(detailSchema) });
const pageSchema = z.object({items:z.array(detailSchema),total:z.number(),page:z.number(),pageSize:z.number(),totalPages:z.number()});
const nothing = z.unknown();
export class SupabaseDataProvider implements DataProvider {
  private db: DatabaseClient;
  constructor(config: SupabaseConfig, private readonly dispatch?: PipelineDispatch, request: typeof fetch = fetch) { this.db = new DatabaseClient(config,request); }
  private detail(s: z.infer<typeof detailSchema>, settings: ScoringSettings): StartupDetail { return { ...s, scoreBreakdown:scoreStartup(s,s.contacts,s.matches,settings,new Date()).breakdown }; }
  async listStartups(query: StartupQuery) {
    const q = querySchema.parse(query);
    q.page = Math.max(1,Math.floor(q.page || 1)); q.pageSize = Math.min(100,Math.max(1,Math.floor(q.pageSize || 25)));
    const page = await this.db.rpc("galsi_list_startups",pageSchema,{q});
    const items: StartupRow[] = page.items.map(({contacts,matches,...s}) => ({...s,topToolMatch:matches[0]??null,primaryFounder:contacts.find(c=>c.isFounder)??null}));
    return {...page,items};
  }
  async getStartup(id: string) { const s = await this.db.rpc("galsi_get_startup",detailSchema.nullable(),{p_id:id}); return s ? this.detail(s,await this.getScoringSettings()) : null; }
  private async commit(operation: string, prepare: (snapshot: z.infer<typeof snapshotSchema>) => {payload:unknown;startups:z.infer<typeof detailSchema>[];settings:ScoringSettings}) {
    for (let attempt=0;attempt<4;attempt++) {
      const snapshot = await this.db.rpc("galsi_snapshot",snapshotSchema);
      const {payload,startups,settings} = prepare(snapshot); const asOf = new Date();
      const scores = startups.map(s=>{const result=scoreStartup(s,s.contacts,s.matches,settings,asOf);return {id:s.id,priorityScore:result.total,priorityTier:result.tier};});
      if (await this.db.rpc("galsi_commit",z.boolean(),{p_revision:snapshot.revision,p_operation:operation,p_payload:payload,p_scores:scores})) return;
    }
    throw new Error("Data changed repeatedly; please retry");
  }
  async updateStartup(id: string, input: StartupPatch) {
    const patch = patchSchema.parse(input);
    await this.commit("startup",s=>{const current=s.startups.find(v=>v.id===id);if(!current)throw new Error("Startup not found");const updated={...current,...patch};validateStartupRelations(startupSchema.parse(updated));return {payload:{id,patch:toSnake(patch),locks:Object.keys(patch)},startups:[updated],settings:s.settings};});
    const result=await this.getStartup(id);if(!result)throw new Error("Startup not found");return result;
  }
  async unlockField(id: string, field: keyof Startup) {
    if (!(field in startupSchema.shape)) throw new Error("Unknown startup field");
    await this.commit("unlock",s=>{if(!s.startups.some(v=>v.id===id))throw new Error("Startup not found");return {payload:{id,field},startups:[],settings:s.settings};});
    const result=await this.getStartup(id);if(!result)throw new Error("Startup not found");return result;
  }
  async exportStartupsCsv(query: StartupQuery) {
    const q=querySchema.parse(query);q.page=1;q.pageSize=100;
    const result=await this.db.rpc("galsi_list_startups",pageSchema,{q,all_rows:true});
    const columns=["id","name","vertical","stage","hqCity","hqState","hqCountry","priorityTier","priorityScore","outreachStatus"] as const;
    const cell=(value: unknown)=>{let s=value==null?"":String(value);if(/^[\s]*[=+@-]/.test(s))s="'"+s;return /[",\r\n]/.test(s)?`"${s.replaceAll('"','""')}"`:s;};
    return [columns.join(","),...result.items.map(s=>columns.map(c=>cell(s[c])).join(","))].join("\r\n")+"\r\n";
  }
  async getFilterOptions(): Promise<FilterOptions> {
    const [page,sources]=await Promise.all([this.db.rpc("galsi_list_startups",pageSchema,{q:{lifeSciencesOnly:false},all_rows:true}),this.listSources()]);
    const distinct=<T extends string>(values:(T|null)[]):T[]=>[...new Set(values.filter((v):v is T=>v!==null))].sort((a,b)=>a.localeCompare(b));
    return {verticals:distinct(page.items.map(s=>s.vertical)),subHorizontals:distinct(page.items.map(s=>s.subHorizontal)),stages:[...STAGES],sources:sources.map(({id,name})=>({id,name})),states:distinct(page.items.map(s=>s.hqState)),countries:distinct(page.items.map(s=>s.hqCountry)),outreachStatuses:[...OUTREACH_STATUSES]};
  }
  listTools() { return this.db.call("tools?order=name.asc,id.asc",z.array(toolSchema)); }
  async upsertTool(input: ToolInput) {
    const {id,...fields}=toolInputSchema.parse(input);
    const rows=await this.db.call(id?`tools?id=eq.${encodeURIComponent(id)}`:"tools",z.array(toolSchema),id?"PATCH":"POST",toSnake(fields));
    if(!rows[0])throw new Error("Tool not found");await this.commit("rescore",s=>({payload:{},startups:s.startups,settings:s.settings}));return rows[0];
  }
  async deleteTool(id: string) { await this.db.call(`tools?id=eq.${encodeURIComponent(id)}`,nothing,"DELETE"); await this.commit("rescore",s=>({payload:{},startups:s.startups,settings:s.settings})); }
  listSources() { return this.db.call("sources?order=name.asc,id.asc",z.array(sourceSchema)); }
  async getScoringSettings() { const rows=await this.db.call("scoring_settings?select=settings&id=eq.true",z.array(z.object({settings:settingsSchema})));if(!rows[0])throw new Error("Scoring settings missing");return rows[0].settings; }
  async updateScoringSettings(input: ScoringSettings) { const settings=settingsSchema.parse(input);await this.commit("settings",s=>({payload:settings,startups:s.startups,settings}));return this.getScoringSettings(); }
  async triggerPipelineRun(options: {mode: PipelineMode;sourceIds?:string[]}) {
    const opts=z.object({mode:z.enum(["all","sources","rematch"]),sourceIds:z.array(z.string()).optional()}).strict().parse(options);
    if(opts.mode==="sources"&&!opts.sourceIds?.length)throw new Error("Select at least one source");
    const sources=await this.listSources(); const ids=[...new Set(opts.sourceIds??[])];
    if(ids.some(id=>!sources.some(s=>s.id===id)))throw new Error("Unknown source");
    if(!this.dispatch)throw new Error("Pipeline dispatch is not configured; milestone 6 wires GitHub Actions");
    const rows=await this.db.call("pipeline_runs",z.array(runSchema),"POST",{mode:opts.mode,summary:`Queued ${opts.mode} run; awaiting workflow execution`,source_ids:opts.mode==="all"?sources.map(s=>s.id):opts.mode==="sources"?ids:[]});
    const run=rows[0];if(!run)throw new Error("Run creation failed");
    try { await this.dispatch(run,opts.mode==="sources"?ids:[]); }
    catch { await this.db.call(`pipeline_runs?id=eq.${run.id}`,nothing,"PATCH",{status:"failed",finished_at:new Date().toISOString(),errors:[{sourceId:"workflow",message:"Workflow dispatch failed; check server configuration and retry"}],summary:"Workflow dispatch failed"});throw new Error(`Workflow dispatch failed (run ${run.id})`); }
    return run;
  }
  async getPipelineRun(id: string) { const rows=await this.db.call(`pipeline_runs?id=eq.${encodeURIComponent(id)}`,z.array(runSchema));if(!rows[0])throw new Error("Pipeline run not found");return rows[0]; }
  async listPipelineRuns(limit=20) { if(!Number.isFinite(limit))throw new Error("Invalid history limit");if(limit<=0)return [];return this.db.call(`pipeline_runs?order=triggered_at.desc,id.asc&limit=${Math.floor(limit)}`,z.array(runSchema)); }
}
