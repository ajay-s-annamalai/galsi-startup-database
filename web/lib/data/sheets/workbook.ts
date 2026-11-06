import { createHash } from "node:crypto";
import { z } from "zod";
import { DEFAULT_SCORING_SETTINGS, scoreStartup } from "../../scoring";
import { STAGES, OUTREACH_STATUSES, VERTICALS } from "../../taxonomy";
import type { StartupDetail, ScoringSettings, Tool } from "../../types";
import { detailSchema, settingsSchema, toolSchema, validateStartupRelations } from "../validation";
import catalog from "../seed/tools.json";
import type { SheetSnapshot } from "./transport";
export const COLUMNS={name:"Startup Name",website:"Website",domain:"Domain",logoUrl:"Logo URL",hqCity:"HQ City",hqState:"HQ State",hqCountry:"HQ Country",vertical:"Vertical",subHorizontal:"Sub Horizontal",isLifeSciences:"Is Life Sciences?",descriptionShort:"Description Short",descriptionLong:"Description Long",stage:"Stage",lastFundingDate:"Last Funding Date",employeeCountMin:"Employees (Min)",employeeCountMax:"Employees (Max)",priorityScore:"Priority Score (0-100)",priorityTier:"Priority Tier (auto)",outreachStatus:"Outreach Status",notes:"Notes"} as const;
const idFor=(v:string)=>createHash("sha256").update(v).digest("hex").slice(0,32);
const nullable=(s:string)=>s.trim()||null;
function numeric(s:string){if(!s.trim())return null;const value=Number(s.replaceAll(",",""));if(!Number.isFinite(value))throw new Error(`Invalid spreadsheet number: ${s}`);return value;}
function date(s:string){if(!s.trim()||/^\d{4}-\d{2}$/.test(s.trim()))return null;const d=new Date(s);if(!Number.isFinite(d.getTime()))throw new Error("Invalid spreadsheet date");return d.toISOString().slice(0,10);}
const extraSchema=z.object({id:z.string(),identity:z.string(),lockedFields:z.array(z.string()),createdAt:z.string(),updatedAt:z.string(),lat:z.number().nullable(),lng:z.number().nullable(),lifeSciencesConfidence:z.number()});
export interface Workbook { rows:{index:number;detail:StartupDetail}[]; headerIndex:number;headers:string[];settings:ScoringSettings;tools:Tool[] }
export interface ReviewedMatch {startup_name:string;top_tool_match:string;top_tool_match_score:number;top_tool_match_reason:string}
export function readWorkbook(snapshot:SheetSnapshot,asOf=new Date(),reviewed:ReviewedMatch[]=[]):Workbook{
 const headerIndex=snapshot.values.findIndex(r=>r.includes("Startup Name")&&r.includes("Website"));if(headerIndex<0)throw new Error("Expected a worksheet with Startup Name and Website columns");
 const headers=snapshot.values[headerIndex];for(const key of ["Startup Name","Outreach Status","Notes"])if(!headers.includes(key))throw new Error(`Missing spreadsheet column: ${key}`);
 const settings=settingsSchema.parse(snapshot.state.settings?{...snapshot.state.settings as ScoringSettings,verticalMultipliers:{...DEFAULT_SCORING_SETTINGS.verticalMultipliers,...(snapshot.state.settings as ScoringSettings).verticalMultipliers}}:DEFAULT_SCORING_SETTINGS);const tools=z.array(toolSchema).parse(snapshot.state.tools??catalog);
 const extras=z.array(extraSchema).parse(snapshot.state.startups??[]);const seen=new Set<string>();
 const rows:Workbook["rows"]=[];
 for(let index=headerIndex+1;index<snapshot.values.length;index++){
  const values=snapshot.values[index];const get=(key:string)=>values[headers.indexOf(key)]??"";const name=get("Startup Name").trim();if(!name)continue;
  const website=nullable(get("Website"));let domain=nullable(get("Domain"))?.toLowerCase()??null;
  if(!domain&&website){try{domain=new URL(website).hostname.replace(/^www\./,"");}catch{throw new Error(`Invalid Website at spreadsheet row ${index+1}`);}}
  const identity=domain??name.toLowerCase();const extra=extras.find(e=>e.identity===identity);const id=extra?.id??idFor(identity);
  if(seen.has(id))throw new Error(`Duplicate startup identity at spreadsheet row ${index+1}; merge duplicate domains before using this backend`);seen.add(id);
  const stamp=extra?.createdAt??"1970-01-01T00:00:00.000Z";
  const stageValue=get("Stage").trim().toLowerCase().replace(/[()]/g,"").replace(/[ -]+/g,"_")||"unknown";if(!(STAGES as readonly string[]).includes(stageValue))throw new Error(`Unrecognized Stage at spreadsheet row ${index+1}`);
  const verticalText=get("Vertical").trim();const aliases:Record<string,string>={"medtech":"Med-Tech / Devices","pharmaceuticals & biopharma":"Therapeutics","healthcare services":"Digital Health","medtech / digital health":"Med-Tech / Devices","therapeutics / medtech":"Therapeutics"};const canonical=aliases[verticalText.toLowerCase()]??verticalText;const vertical=Object.keys(VERTICALS).find(v=>v.toLowerCase()===canonical.toLowerCase())??null;if(verticalText&&!vertical)throw new Error(`Unrecognized Vertical at spreadsheet row ${index+1}`);
  const status=get("Outreach Status").trim().toLowerCase().replace(/[ -]+/g,"_")||"not_contacted";if(!(OUTREACH_STATUSES as readonly string[]).includes(status))throw new Error(`Unrecognized Outreach Status at spreadsheet row ${index+1}`);
  const ls=get("Is Life Sciences?").trim().toLowerCase();if(ls&&!['true','false','yes','no','1','0'].includes(ls))throw new Error(`Invalid Is Life Sciences? value at spreadsheet row ${index+1}`);
  const source=get("Accelerator").trim();const reviewedMatch=reviewed.find(m=>m.startup_name.toLowerCase()===name.toLowerCase());const sheetToolName=get("Top Tool Match").trim();const toolName=sheetToolName||reviewedMatch?.top_tool_match||"";const tool=tools.find(t=>t.name.toLowerCase()===toolName.toLowerCase());
  const founder=get("Founder Name").trim();const email=nullable(get("Founder Email"));const founderPresent=!!(founder||email);
  const s=detailSchema.parse({id,name,website,domain,logoUrl:nullable(get("Logo URL")),descriptionShort:get("Description Short"),descriptionLong:get("Description Long"),hqCity:nullable(get("HQ City")),hqState:nullable(get("HQ State")),hqCountry:nullable(get("HQ Country")),lat:extra?.lat??null,lng:extra?.lng??null,vertical,subHorizontal:nullable(get("Sub Horizontal")),stage:stageValue,lastFundingDate:date(get("Last Funding Date")),employeeCountMin:numeric(get("Employees (Min)")),employeeCountMax:numeric(get("Employees (Max)")),isLifeSciences:ls?!['false','no','0'].includes(ls):!['Digital Tech','Other (Environmental)'].includes(vertical??''),lifeSciencesConfidence:extra?.lifeSciencesConfidence??0,priorityScore:0,priorityTier:"low",outreachStatus:status,notes:get("Notes"),lockedFields:extra?.lockedFields??[],createdAt:stamp,updatedAt:extra?.updatedAt??stamp,lastScrapedAt:date(get("Last Verified Date")),
   sources:source?[{sourceId:idFor('source:'+source),sourceName:source,sourceProfileUrl:get("Source Profile URL"),cohortOrYear:nullable(get("Cohort Or Year")),rawTags:[],firstSeenAt:stamp,lastSeenAt:extra?.updatedAt??stamp}]:[],
   contacts:founderPresent?[{id:idFor(id+':founder'),name:founder,title:nullable(get("Founder Title")),email,phone:nullable(get("Founder Phone")),linkedinUrl:nullable(get("Founder LinkedIn")),sourceUrl:get("Contact Source"),isFounder:true}]:[],
   matches:toolName&&(!tool||(tool.active&&tool.audience==='startup'))?[{toolId:tool?.id??idFor('tool:'+toolName),toolName,score:sheetToolName?(numeric(get("Top Tool Match Score (0-100)"))??0):(reviewedMatch?.top_tool_match_score??0),reason:sheetToolName?get("Top Tool Match Reason"):(reviewedMatch?.top_tool_match_reason??""),matchedAt:sheetToolName?stamp:"2026-10-23T00:00:00Z"}]:[]});
  if(s.employeeCountMin!==null&&s.employeeCountMax!==null&&s.employeeCountMin>s.employeeCountMax)throw new Error(`Invalid team size at spreadsheet row ${index+1}`);const calculated=scoreStartup(s,s.contacts,s.matches,settings,asOf);
  const storedScore=numeric(get("Priority Score (0-100)"));if(storedScore!==null&&(storedScore<0||storedScore>100))throw new Error(`Invalid Priority Score at spreadsheet row ${index+1}`);
  const score=storedScore??calculated.total;rows.push({index,detail:{...s,priorityScore:score,priorityTier:score>=settings.tierThresholds.high?'high':score>=settings.tierThresholds.medium?'medium':'low',scoreBreakdown:calculated.breakdown}});
 }
 return {rows,headerIndex,headers,settings,tools};
}
export function writeWorkbook(snapshot:SheetSnapshot,book:Workbook){
 const values=structuredClone(snapshot.values);
 for(const {index,detail:s} of book.rows){for(const [key,column]of Object.entries(COLUMNS)){const i=book.headers.indexOf(column);if(i<0)continue;const v=s[key as keyof typeof COLUMNS];if(key==="lastFundingDate"&&v===null&&/^\d{4}-\d{2}$/.test(values[index][i]??""))continue;values[index][i]=v===null?'':typeof v==='boolean'?String(v).toUpperCase():String(v);}}
 for(const {index,detail:s}of book.rows){const match=s.matches[0];for(const [column,value]of [["Top Tool Match",match?.toolName??""],["Top Tool Match Score (0-100)",match?String(match.score):""],["Top Tool Match Reason",match?.reason??""]]){const c=book.headers.indexOf(column);if(c>=0)values[index][c]=value;}}
 const state={...snapshot.state,settings:book.settings,tools:book.tools,startups:book.rows.map(({detail:s})=>({id:s.id,identity:s.domain??s.name.toLowerCase(),lockedFields:s.lockedFields,createdAt:s.createdAt,updatedAt:s.updatedAt,lat:s.lat,lng:s.lng,lifeSciencesConfidence:s.lifeSciencesConfidence}))};
 return {values,state};
}
