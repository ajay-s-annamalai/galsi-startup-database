import "server-only";
import type { DataProvider } from "../provider";
import type { StartupQuery, Startup, StartupPatch, ToolInput, ScoringSettings, PipelineMode, PipelineRun, SourceWithHealth } from "../../types";
import { STAGES, OUTREACH_STATUSES } from "../../taxonomy";
import { scoreStartup } from "../../scoring";
import { patchSchema, querySchema, settingsSchema, toolInputSchema, validateStartupRelations } from "../validation";
import { GoogleSheetsTransport, type SheetsConfig, type SheetsTransport } from "./transport";
import reviewedMatches from "./reviewed-matches.json";
import { readWorkbook, writeWorkbook, type Workbook } from "./workbook";
export class GoogleSheetsDataProvider implements DataProvider {
 private transport:SheetsTransport;
 private queue:Promise<unknown>=Promise.resolve();
 constructor(private config:SheetsConfig,transport?:SheetsTransport){this.transport=transport??new GoogleSheetsTransport(config);}
 private read(snapshot:Awaited<ReturnType<SheetsTransport["read"]>>){return readWorkbook(snapshot,new Date(),this.config.spreadsheetId==="1bhH0DDdGGldssctCQcMTjwwMMc77bwppqWd1n7pNRRQ"?reviewedMatches:[]);}
 private async load(){return this.read(await this.transport.read());}
 private mutate<T>(change:(book:Workbook)=>T):Promise<T>{const action=async()=>{const snapshot=await this.transport.read();const book=this.read(snapshot);const result=change(book);const next=writeWorkbook(snapshot,book);await this.transport.write(snapshot,next.values,next.state);return structuredClone(result);};const pending=this.queue.then(action,action);this.queue=pending.catch(()=>{});return pending;}
 private rescore(book:Workbook){const now=new Date();for(const {detail:s}of book.rows){const result=scoreStartup(s,s.contacts,s.matches,book.settings,now);s.priorityScore=result.total;s.priorityTier=result.tier;s.scoreBreakdown=result.breakdown;}}
 async listStartups(input:StartupQuery){const q=querySchema.parse(input);const book=await this.load();let items=book.rows.map(r=>r.detail);const search=q.search?.trim().toLowerCase();
  const includes=(filter:string[]|undefined,value:string|null)=>!filter?.length||(value!==null&&filter.includes(value));
  items=items.filter(s=>(q.lifeSciencesOnly===false||s.isLifeSciences)&&(!search||`${s.name} ${s.descriptionShort} ${s.descriptionLong}`.toLowerCase().includes(search))&&includes(q.verticals,s.vertical)&&includes(q.subHorizontals,s.subHorizontal)&&includes(q.stages,s.stage)&&includes(q.priorityTiers,s.priorityTier)&&includes(q.states,s.hqState)&&includes(q.countries,s.hqCountry)&&includes(q.outreachStatuses,s.outreachStatus)&&(!q.sourceIds?.length||s.sources.some(l=>q.sourceIds!.includes(l.sourceId))));
  const sort=q.sortBy??'priorityScore';const direction=q.sortDirection==='asc'?1:-1;
  items.sort((a,b)=>{const x=a[sort],y=b[sort];if(x===null&&y!==null)return 1;if(y===null&&x!==null)return -1;const comparison=typeof x==='number'&&typeof y==='number'?x-y:String(x??'').toLowerCase().localeCompare(String(y??'').toLowerCase());return comparison*direction||a.id.localeCompare(b.id);});
  const page=Math.max(1,Math.floor(q.page||1));const pageSize=Math.min(100,Math.max(1,Math.floor(q.pageSize||25)));const total=items.length;
  return {items:items.slice((page-1)*pageSize,page*pageSize).map(({contacts,matches,scoreBreakdown,...s})=>({...s,topToolMatch:matches[0]??null,primaryFounder:contacts.find(c=>c.isFounder)??null})),total,page,pageSize,totalPages:Math.ceil(total/pageSize)};
 }
 async getStartup(id:string){return (await this.load()).rows.find(r=>r.detail.id===id)?.detail??null;}
 async updateStartup(id:string,input:StartupPatch){const patch=patchSchema.parse(input);return this.mutate(book=>{const row=book.rows.find(r=>r.detail.id===id);if(!row)throw new Error('Startup not found');Object.assign(row.detail,patch);validateStartupRelations(row.detail);row.detail.lockedFields=[...new Set([...row.detail.lockedFields,...Object.keys(patch)])];row.detail.updatedAt=new Date().toISOString();this.rescore(book);return row.detail;});}
 async unlockField(id:string,field:keyof Startup){return this.mutate(book=>{const row=book.rows.find(r=>r.detail.id===id);if(!row)throw new Error('Startup not found');if(!(field in row.detail))throw new Error('Unknown startup field');row.detail.lockedFields=row.detail.lockedFields.filter(f=>f!==field);row.detail.updatedAt=new Date().toISOString();return row.detail;});}
 async exportStartupsCsv(q:StartupQuery){const rows=[];for(let page=1;;page++){const batch=await this.listStartups({...q,page,pageSize:100});rows.push(...batch.items);if(page>=batch.totalPages)break;}
  const columns=['id','name','vertical','stage','hqCity','hqState','hqCountry','priorityTier','priorityScore','outreachStatus'] as const;const cell=(v:unknown)=>{let s=v==null?'':String(v);if(/^\s*[=+@-]/.test(s))s="'"+s;return /[",\n\r]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;};return [columns.join(','),...rows.map(s=>columns.map(c=>cell(s[c])).join(','))].join('\r\n')+'\r\n';
 }
 async getFilterOptions(){const book=await this.load();const rows=book.rows.map(r=>r.detail);const unique=<T extends string>(v:(T|null)[])=>[...new Set(v.filter((s):s is T=>s!==null))].sort((a,b)=>a.localeCompare(b));return {verticals:unique(rows.map(s=>s.vertical)),subHorizontals:unique(rows.map(s=>s.subHorizontal)),stages:[...STAGES],sources:this.sources(book).map(({id,name})=>({id,name})),states:unique(rows.map(s=>s.hqState)),countries:unique(rows.map(s=>s.hqCountry)),outreachStatuses:[...OUTREACH_STATUSES]};}
 async listTools(){return (await this.load()).tools;}
 async upsertTool(input:ToolInput){const parsed=toolInputSchema.parse(input);return this.mutate(book=>{if(parsed.id&&!book.tools.some(t=>t.id===parsed.id))throw new Error('Tool not found');const tool={...parsed,id:parsed.id??crypto.randomUUID()};book.tools=[...book.tools.filter(t=>t.id!==tool.id),tool];for(const {detail:s}of book.rows)s.matches=s.matches.filter(m=>m.toolId!==tool.id||(tool.active&&tool.audience==='startup')).map(m=>m.toolId===tool.id?{...m,toolName:tool.name}:m);this.rescore(book);return tool;});}
 async deleteTool(id:string){await this.mutate(book=>{book.tools=book.tools.filter(t=>t.id!==id);for(const {detail:s}of book.rows)s.matches=s.matches.filter(m=>m.toolId!==id);this.rescore(book);});}
 private sources(book:Workbook):SourceWithHealth[]{const result=new Map<string,SourceWithHealth>();for(const {detail:s,index}of book.rows)for(const link of s.sources){const existing=result.get(link.sourceId);if(existing){existing.lastCount++;continue;}result.set(link.sourceId,{id:link.sourceId,name:link.sourceName,university:'',url:link.sourceProfileUrl,kind:'accelerator',lastRunAt:null,lastStatus:null,lastCount:1,isManualSeed:true,notes:'Managed in the Google Sheets Accelerator column; source kind is an application default.',errors:[]});}return [...result.values()].sort((a,b)=>a.name.localeCompare(b.name));}
 async listSources(){return this.sources(await this.load());}
 async getScoringSettings(){return (await this.load()).settings;}
 async updateScoringSettings(input:ScoringSettings){const settings=settingsSchema.parse(input);return this.mutate(book=>{book.settings=settings;this.rescore(book);return settings;});}
 async triggerPipelineRun(_opts:{mode:PipelineMode;sourceIds?:string[]}):Promise<PipelineRun>{throw new Error('The scraping pipeline is not configured for the Google Sheets backend');}
 async getPipelineRun(_id:string):Promise<PipelineRun>{throw new Error('Pipeline run not found');}
 async listPipelineRuns(_limit=20):Promise<PipelineRun[]>{return [];}
}
